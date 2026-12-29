<?php

namespace Modules\Catalog\Services;

use App\Services\MarketplaceSettings;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\Variant;
use Modules\Users\Models\User;

/** Address, method and time of the buyer's one parcel (F-243 to F-254). */
final class Shipping
{
    /** How many deliverable days the courier offers. */
    private const COURIER_DAYS = 7;

    /** @param array $cart the cart as Cart::show() presents it */
    public function state(User $user, array $cart, string $locale): array
    {
        $saved = DB::table('checkout_shipping')->where('user_id', $user->id)->first();
        $book = $user->marketplaceAddresses();
        $address = ($saved?->address_id ? (clone $book)->find($saved->address_id) : null)
            ?? (clone $book)->orderByDesc('is_default')->latest('id')->first();
        $methods = $address ? $this->methods($user->id, $cart, (int) $address->city_id, $locale) : [];
        $byId = array_column($methods, null, 'id');

        $method = $byId[$saved?->method_id] ?? null;
        $notice = $address && $saved?->method_id && !$method ? 'method' : null;
        $method ??= count($methods) === 1 ? $methods[0] : null;

        $date = $slot = null;
        if ($method && $method['kind'] === 'courier' && $saved?->date && (int) $saved->method_id === $method['id']) {
            if ($this->isOpen($method, $saved->date, $saved->slot)) {
                [$date, $slot] = [$saved->date, $saved->slot];
            } else {
                $notice = 'slot';
            }
        }
        // A lost method or time is cleared once; everything else stays.
        if ($notice) {
            DB::table('checkout_shipping')->where('user_id', $user->id)->update(
                ($notice === 'method' ? ['method_id' => null] : []) + ['date' => null, 'slot' => null],
            );
        }

        $missing = self::missingProfile($user);
        $goods = (int) $cart['summary']['total'];
        $blocked = !$cart['lines'] || collect($cart['lines'])->contains(fn ($line) => $line['problem'] !== null);
        $problem = match (true) {
            $blocked => 'blocked',
            !$cart['reservation'] => 'reservation',
            (bool) $missing => 'profile',
            !$address => 'address',
            !$method => 'method',
            $method['kind'] === 'courier' && !$date => 'slot',
            default => null,
        };

        return [
            'profile_missing' => $missing,
            'address_id' => $address?->id,
            'methods' => $methods,
            'method_id' => $method['id'] ?? null,
            'date' => $date,
            'slot' => $slot,
            'notice' => $notice,
            'goods' => $goods,
            // Packs and urgency are services; free shipping is still measured on the goods.
            'packs' => (int) $cart['summary']['packs'],
            'urgent' => (int) $cart['summary']['urgent'],
            'shipping' => $method['cost'] ?? null,
            'total' => (int) $cart['summary']['payable'] + ($method['cost'] ?? 0),
            'problem' => $problem,
        ];
    }

    /** Stores the sent choices; a choice the server cannot offer is refused. */
    public function select(User $user, array $cart, array $choice, string $locale): array
    {
        $current = $this->state($user, $cart, $locale);
        $address = $current['address_id'];
        $methods = array_column($current['methods'], null, 'id');
        if (isset($choice['address_id'])) {
            $found = $user->marketplaceAddresses()->find($choice['address_id']);
            if (!$found) throw new CartError('address', 422);
            $address = $found->id;
            $methods = array_column($this->methods($user->id, $cart, (int) $found->city_id, $locale), null, 'id');
        }
        $saved = DB::table('checkout_shipping')->where('user_id', $user->id)->first();
        $method = $choice['method_id'] ?? $saved?->method_id ?? $current['method_id'];
        if (isset($choice['method_id']) && !isset($methods[$method])) throw new CartError('method');
        $same = (int) $method === (int) $saved?->method_id;
        $date = $same ? $saved?->date : null;
        $slot = $same ? $saved?->slot : null;
        if (isset($choice['date'])) {
            if (!isset($methods[$method]) || !$this->isOpen($methods[$method], $choice['date'], $choice['slot'])) {
                throw new CartError('slot');
            }
            [$date, $slot] = [$choice['date'], $choice['slot']];
        }
        DB::table('checkout_shipping')->updateOrInsert(
            ['user_id' => $user->id],
            ['address_id' => $address, 'method_id' => $method, 'date' => $date, 'slot' => $slot],
        );

        return $this->state($user, $cart, $locale);
    }

    /** Whether everything needed before paying is there; the preselected values are stored too. */
    public function confirm(User $user, array $cart, string $locale): array
    {
        $state = $this->state($user, $cart, $locale);
        if ($state['problem']) throw new CartError($state['problem'], 409);
        DB::table('checkout_shipping')->updateOrInsert(['user_id' => $user->id], [
            'address_id' => $state['address_id'], 'method_id' => $state['method_id'], 'date' => $state['date'], 'slot' => $state['slot'],
        ]);

        return $state;
    }

    /** Takes one place of a courier slot for a new order; false when the slot is full (D-14). */
    public function book(int $order, int $method, string $date, string $slot): bool
    {
        return DB::transaction(function () use ($order, $method, $date, $slot) {
            $row = DB::table('shipping_methods')->where('id', $method)->lockForUpdate()->first();
            $capacity = collect(json_decode($row?->slots ?? '[]', true))->firstWhere('key', $slot)['capacity'] ?? 0;
            // A locking read: inside a longer transaction a plain count still shows the older picture,
            // without the place another buyer took while this one waited for the method.
            $taken = DB::table('shipping_slot_bookings')->where(['method_id' => $method, 'date' => $date, 'slot' => $slot])
                ->lockForUpdate()->count();
            if ($taken >= $capacity) return false;
            DB::table('shipping_slot_bookings')->insert([
                'method_id' => $method, 'order_id' => $order, 'date' => $date, 'slot' => $slot,
                'created_at' => now(), 'updated_at' => now(),
            ]);

            return true;
        }, 3);
    }

    public function booked(int $order): bool
    {
        return DB::table('shipping_slot_bookings')->where('order_id', $order)->exists();
    }

    /** A cancelled or expired order gives its place back. */
    public function release(int $order): void
    {
        DB::table('shipping_slot_bookings')->where('order_id', $order)->delete();
    }

    /** The coming days of one courier, for a new time agreed on the phone. */
    public function openDays(int $method, int $buyer): array
    {
        $row = DB::table('shipping_methods')->where('id', $method)->where('kind', 'courier')->first();
        if (!$row) return [];
        $values = MarketplaceSettings::read()['values'];
        $now = CarbonImmutable::now('Asia/Tehran');
        $off = fn (CarbonImmutable $date) => in_array($date->dayOfWeekIso, $values['weekly_days_off'])
            || in_array($date->toDateString(), $values['holidays'], true);

        return $this->courierDays($row, $now, $now, $off, $buyer);
    }

    /** @return list<string> account fields that must be filled before ordering (F-232) */
    public static function missingProfile(User $user): array
    {
        $values = [
            'first_name' => $user->first_name, 'last_name' => $user->last_name, 'national_id' => $user->national_id,
            'birth_date' => $user->birth_date, 'gender' => in_array($user->gender, ['female', 'male'], true) ? $user->gender : null,
            'contact_email' => $user->contact_email ?? $user->email,
        ];

        return array_keys(array_filter($values, fn ($value) => blank($value)));
    }

    /** The longest preparation of the goods, in working days. */
    private function preparationDays(array $cart): int
    {
        $ids = collect($cart['lines'])->whereNull('problem')->pluck('variant_id')->unique();
        $categories = Variant::with('productModel')->whereIn('id', $ids)->get()->pluck('productModel.category_id')->filter()->unique();

        return (int) Category::whereIn('id', $categories)->get()->max(fn ($category) => (int) ($category->model_defaults['days'] ?? 0));
    }

    /** The methods for one city; $buyer is 0 when no unpaid order of theirs would be replaced. */
    public function methods(int $buyer, array $cart, int $city, string $locale): array
    {
        $values = MarketplaceSettings::read()['values'];
        $now = CarbonImmutable::now('Asia/Tehran');
        $preparation = $this->preparationDays($cart);
        $goods = (int) $cart['summary']['total'];
        $off = fn (CarbonImmutable $date) => in_array($date->dayOfWeekIso, $values['weekly_days_off'])
            || in_array($date->toDateString(), $values['holidays'], true);
        // With nothing to wait for, a day off still moves to the next working day.
        $after = fn (int $days) => MarketplaceSettings::addWorkingDays($now, $days === 0 && $off($now) ? 1 : $days, $values);

        return DB::table('shipping_methods')->where('is_active', true)->orderBy('id')->get()
            ->filter(fn ($row) => $row->cities === null || in_array($city, json_decode($row->cities, true), true))
            ->map(function ($row) use ($buyer, $locale, $now, $preparation, $goods, $off, $after) {
                $free = $row->free_from !== null && $goods >= $row->free_from;
                $method = [
                    'id' => (int) $row->id, 'kind' => $row->kind,
                    'name' => $locale === 'en' ? $row->name_en : $row->name_fa,
                    'cost' => $free ? 0 : (int) $row->cost,
                    'free_remaining' => !$free && $row->free_from !== null && $row->cost > 0 ? $row->free_from - $goods : null,
                    'from' => null, 'to' => null, 'days' => [],
                ];
                $first = $after($preparation + $row->days_min);
                if ($row->kind === 'post') {
                    return ['from' => $first->toDateString(), 'to' => $after($preparation + $row->days_max)->toDateString()] + $method;
                }

                return ['days' => $this->courierDays($row, $first, $now, $off, $buyer)] + $method;
            })
            // A courier without any open day is not offered.
            ->filter(fn ($method) => $method['kind'] === 'post' || collect($method['days'])->contains('closed', false))
            ->values()->all();
    }

    private function courierDays(object $row, CarbonImmutable $first, CarbonImmutable $now, \Closure $off, int $user): array
    {
        $weekdays = json_decode($row->weekdays ?? '[]', true);
        $slots = json_decode($row->slots ?? '[]', true);
        // The buyer's own unpaid order is replaced by paying again, so its place is not "taken".
        $taken = DB::table('shipping_slot_bookings')->where('method_id', $row->id)->where('date', '>=', $first->toDateString())
            ->whereNotIn('order_id', DB::table('orders')->where('user_id', $user)->where('manual', false)->where('status', 'pending_payment')->whereNotNull('quote')->select('id'))
            ->selectRaw('date, slot, count(*) as total')->groupBy('date', 'slot')->get()
            ->mapWithKeys(fn ($booking) => [substr($booking->date, 0, 10).' '.$booking->slot => (int) $booking->total]);
        $days = [];
        $open = 0;
        for ($date = $first, $tried = 0; $tried < 60 && $open < self::COURIER_DAYS; $date = $date->addDay(), $tried++) {
            $day = $date->toDateString();
            $closed = $off($date) || !in_array($date->dayOfWeekIso, $weekdays);
            $times = $closed ? [] : array_map(fn ($slot) => [
                'key' => $slot['key'], 'from' => $slot['from'], 'to' => $slot['to'],
                'full' => ($taken[$day.' '.$slot['key']] ?? 0) >= $slot['capacity']
                    || ($day === $now->toDateString() && $slot['from'] <= $now->format('H:i')),
            ], $slots);
            $days[] = ['date' => $day, 'closed' => $closed, 'slots' => $times];
            if (!$closed) $open++;
        }

        return $days;
    }

    public function isOpen(array $method, string $date, ?string $slot): bool
    {
        $day = collect($method['days'])->firstWhere('date', substr($date, 0, 10));

        return $method['kind'] === 'courier' && collect($day['slots'] ?? [])->contains(fn ($time) => $time['key'] === $slot && !$time['full']);
    }
}
