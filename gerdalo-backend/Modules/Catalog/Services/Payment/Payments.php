<?php

namespace Modules\Catalog\Services\Payment;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\CartOwner;
use Modules\Catalog\Services\Checkout;
use Modules\Catalog\Services\DiscountCodes;
use Modules\Catalog\Services\Orders\DesignRequests;
use Modules\Catalog\Services\Orders\OrderMoney;
use Modules\Catalog\Services\Orders\OrderArtwork;
use Modules\Catalog\Services\Orders\OrderHold;
use Modules\Catalog\Services\Orders\OrderWriter;
use Modules\Catalog\Services\SalesStop;
use Modules\Catalog\Services\Shipping;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;

/**
 * Placing an order and settling its payment (F-260 to F-269).
 *
 * Everything that can change one buyer's orders runs under that buyer's cart lock, so a double
 * click, a second tab and a repeated gateway answer each find the work already done. Stock, the
 * discount code and the courier time are also locked rows, for buyers racing each other.
 */
final class Payments
{
    /** Orders that already hold the buyer's money. */
    private const SETTLED = ['paid', 'processing', 'needs_revision', 'preparing', 'shipped', 'delivered', 'refund_due', 'refunded'];

    public function __construct(
        private readonly Cart $cart,
        private readonly Checkout $checkout,
        private readonly DiscountCodes $codes,
        private readonly Shipping $shipping,
        private readonly Gateways $gateways,
        private readonly OrderWriter $writer,
        private readonly OrderHold $hold,
    ) {}

    /**
     * The "pay" button. $quote is the mark of the review the buyer confirmed.
     *
     * @return array{order: int, url: ?string}|array{refused: string, checkout: array}
     */
    public function pay(User $user, string $quote, ?string $gateway, string $locale): array
    {
        $owner = CartOwner::user($user->id);

        return $this->cart->exclusive($owner, function () use ($user, $owner, $quote, $gateway, $locale) {
            // The gateway may already have answered an earlier try.
            foreach ($this->openAttempts($user->id) as $id) $this->settle($id);

            // Pressed again right after an order was settled: the same order, not a second one.
            $done = Order::where('user_id', $user->id)->where('quote', $quote)->whereIn('status', ['paid', 'finance_review', 'refund_due'])
                ->where('updated_at', '>', now()->subMinutes(2))->latest('id')->first();
            if ($done) return ['order' => $done->id, 'url' => null];

            $placed = DB::transaction(fn () => $this->place($user, $owner, $quote, $gateway, $locale), 5);
            if (isset($placed['refused'])) return $placed;
            [$order, $attempt] = $placed;

            return ['order' => $order, 'url' => $attempt ? $this->open($attempt) : null];
        });
    }

    /** "Back to cart" after a definite failure gives the unpaid order up (F-268). */
    public function cancel(User $user, int $id): void
    {
        $this->cart->exclusive(CartOwner::user($user->id), function () use ($user, $id) {
            foreach ($this->openAttempts($user->id, $id) as $attempt) $this->settle($attempt);
            DB::transaction(function () use ($user, $id) {
                $order = Order::where('user_id', $user->id)->lockForUpdate()->find($id);
                if (!$order) throw new CartError('missing', 404);
                if ($order->status === 'cancelled') return;
                if ($order->status !== 'pending_payment' || $this->hasOpen($order->id)) throw new CartError('payment_checking');
                $this->drop($order, 'buyer');
            }, 5);
        });
    }

    /** Asks the gateway about one attempt and applies the answer. */
    public function resolve(int $attempt, bool $returned = false): void
    {
        $user = DB::table('payment_attempts')->join('orders', 'orders.id', 'order_id')
            ->where('payment_attempts.id', $attempt)->value('user_id');
        if ($user === null) return;
        $this->cart->exclusive(CartOwner::user($user), fn () => $this->settle($attempt, $returned));
    }

    /** Looks up open payments again and ends orders whose time ran out; scheduled every minute. */
    public function sweep(): void
    {
        $open = DB::table('payment_attempts')->whereIn('status', ['open', 'unknown'])
            ->where('updated_at', '<=', now()->subMinute())->orderBy('updated_at')->limit(50)->pluck('id');
        foreach ($open as $id) rescue(fn () => $this->resolve($id));

        $ended = Order::where('status', 'pending_payment')->where('reserved_until', '<=', now())
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('payment_attempts')->whereColumn('open_order_id', 'orders.id'))
            ->limit(100)->get(['id', 'user_id']);
        foreach ($ended as $row) {
            rescue(fn () => $this->cart->exclusive(CartOwner::user($row->user_id), fn () => DB::transaction(function () use ($row) {
                $order = Order::lockForUpdate()->find($row->id);
                if ($order?->status !== 'pending_payment' || $this->hasOpen($order->id)) return;
                $this->drop($order);
                $this->tell($order, 'order_cancelled');
            }, 5)));
        }
    }

    /** The finance team gives a mismatched payment back; approving it by hand is not possible (D-12). */
    public function refund(int $id): Order
    {
        $user = Order::whereKey($id)->value('user_id');
        abort_if($user === null, 404);

        return $this->cart->exclusive(CartOwner::user($user), fn () => DB::transaction(function () use ($id) {
            $order = Order::lockForUpdate()->findOrFail($id);
            // Somebody else decided first: the caller sees the new state.
            if ($order->status !== 'finance_review') return $order;
            $this->giveBack($order, $order->problem ?? 'amount');

            return $order;
        }, 5));
    }

    /** The result page of one order of this buyer (F-266). */
    public function status(User $user, int $id, string $locale): array
    {
        $order = Order::where('user_id', $user->id)->whereNotNull('quote')->find($id);
        if (!$order) throw new CartError('missing', 404);
        // The page asks every few seconds; the gateway is not asked more often than that.
        $due = DB::table('payment_attempts')->where('open_order_id', $id)->where('updated_at', '<=', now()->subSeconds(4))->value('id');
        if ($due) rescue(fn () => $this->resolve($due));
        if ($order->reserved_until?->isPast()) rescue(fn () => $this->sweep());
        $order->refresh();

        $attempt = DB::table('payment_attempts')->where('order_id', $id)
            ->orderByRaw("CASE WHEN status IN ('paid','mismatch') THEN 0 ELSE 1 END")->orderByDesc('id')->first();
        $result = match (true) {
            $order->status === 'cancelled' => $order->problem ? 'cancelled' : 'expired',
            $order->status === 'finance_review' => 'mismatch',
            $order->status === 'refund_due', $order->status === 'refunded' => 'refund',
            $order->status === 'checking_payment' => 'unknown',
            $order->status === 'pending_payment' => in_array($attempt?->status, ['open', 'unknown'], true) ? 'unknown' : 'failed',
            default => 'paid',
        };
        $snapshot = $order->snapshot;
        $delivery = $snapshot['delivery'];

        return [
            // A manual order is paid again through its own link.
            'link' => $order->manual ? $order->pay_token : null,
            'id' => $order->id, 'status' => $order->status, 'result' => $result,
            'total' => (int) $order->total_toman, 'quote' => $order->quote,
            'tracking' => $attempt?->tracking_code, 'gateway' => $attempt?->gateway,
            'reserved_until' => $order->reserved_until?->toIso8601ZuluString(),
            'now' => now()->toIso8601ZuluString(),
            'delivery' => [
                'kind' => $delivery['kind'], 'name' => $delivery['name'][$locale], 'from' => $delivery['from'],
                'to' => $delivery['to'], 'date' => $delivery['date'], 'slot' => $delivery['slot'],
                // The paid courier time was full; a new one is agreed by phone.
                'reschedule' => $order->problem === 'slot',
            ],
            // Shown before paying again, and the contact form once the order is paid.
            'pack' => OrderMoney::hasPack($order->id),
            'design' => DesignRequests::present($order),
            'address' => [
                'recipient' => $snapshot['recipient']['name'], 'phone' => $snapshot['recipient']['phone'],
                'province' => $snapshot['address']['province'], 'city' => $snapshot['address']['city'],
                'line' => $snapshot['address']['address_line'],
            ],
        ];
    }

    /** What the guest of a payment link sees: the goods, the amount and the time, nothing personal (D-13). */
    public function linkStatus(string $token, string $locale): array
    {
        $order = $this->linked($token);
        $due = DB::table('payment_attempts')->where('open_order_id', $order->id)->where('updated_at', '<=', now()->subSeconds(4))->value('id');
        if ($due) rescue(fn () => $this->resolve($due));
        if ($order->reserved_until?->isPast()) rescue(fn () => $this->sweep());
        $order->refresh();

        $attempt = DB::table('payment_attempts')->where('order_id', $order->id)->orderByDesc('id')->first();
        $state = match (true) {
            $order->status === 'cancelled' => $order->problem ? 'cancelled' : 'expired',
            $order->status === 'finance_review' => 'mismatch',
            $order->status === 'refund_due', $order->status === 'refunded' => 'refund',
            $order->status === 'checking_payment' => 'unknown',
            $order->status !== 'pending_payment' => 'paid',
            $attempt?->status === 'unknown' => 'unknown',
            // An ended time waits only for the answer of a payment already at the bank.
            $order->reserved_until?->isPast() => $attempt?->status === 'open' ? 'unknown' : 'expired',
            $attempt?->status === 'open' => 'open',
            $attempt !== null => 'failed',
            default => 'ready',
        };

        // Design packs are bought with the goods and cannot be cancelled once paid (F-279).
        $packs = array_map(fn ($pack) => ['name' => $pack['name'][$locale], 'price' => $pack['price'],
            'urgent_fee' => $pack['urgent_fee']], $order->snapshot['packs'] ?? []);

        return ($packs ? ['packs' => $packs] : []) + [
            'state' => $state, 'total' => (int) $order->total_toman,
            'items' => DB::table('order_lines')->where('order_id', $order->id)->orderBy('id')->get()->map(function ($line) use ($locale) {
                $label = json_decode($line->label, true);
                $text = $label[$locale] ?? $label['fa'];

                return ['name' => $text['name'] ?? '', 'color' => $text['color'] ?? null, 'size' => $text['size'] ?? null,
                    'image' => $label['image'] ?? null, 'quantity' => (int) $line->quantity, 'total' => (int) $line->total_toman];
            })->all(),
            'shipping' => (int) $order->amounts['shipping'],
            'expires_at' => $order->reserved_until->toIso8601ZuluString(), 'now' => now()->toIso8601ZuluString(),
            'gateways' => in_array($state, ['ready', 'failed'], true) ? $this->gateways->active($locale) : [],
        ];
    }

    /**
     * Pays a manual order through its link. Opening it again never moves the deadline, and a stop of
     * sales does not close a link that was made before it.
     *
     * @return array{url: ?string}
     */
    public function payLink(string $token, ?string $gateway, string $locale): array
    {
        $found = $this->linked($token);

        return $this->cart->exclusive(CartOwner::user($found->user_id), function () use ($found, $gateway, $locale) {
            foreach ($this->openAttempts($found->user_id, $found->id) as $id) $this->settle($id);
            $attempt = DB::transaction(function () use ($found, $gateway, $locale) {
                $order = Order::lockForUpdate()->findOrFail($found->id);
                // Already settled or waiting for an answer: the page shows which.
                if ($order->status !== 'pending_payment') return null;
                if ($order->reserved_until?->isPast()) throw new CartError('expired', 410);
                // The bank sends the payer back in the language they pressed pay in.
                if ($order->locale !== $locale) $order->forceFill(['locale' => $locale])->save();

                return DB::table('payment_attempts')->where('open_order_id', $order->id)->first()
                    ?? $this->attempt($order, $gateway, $locale);
            }, 5);

            return ['url' => $attempt ? $this->open($attempt) : null];
        });
    }

    private function linked(string $token): Order
    {
        $order = Order::where('manual', true)->where('pay_token', $token)->first();
        if (!$order) throw new CartError('missing', 404);

        return $order;
    }

    /** Writes the order and its first payment attempt; returns [order id, attempt] or a refusal. */
    private function place(User $user, CartOwner $owner, string $quote, ?string $gateway, string $locale): array
    {
        $stop = SalesStop::lockedMessage();
        // Orders of the team have their own link; paying on the site never replaces one.
        $unpaid = fn () => Order::where('user_id', $user->id)->where('manual', false)->whereNotNull('quote')
            ->whereIn('status', ['pending_payment', 'checking_payment'])->lockForUpdate()->latest('id')->get();
        if ($stop !== null) {
            // No new order; the one confirmed before the stop stays payable until its time ends (F-426).
            $old = $unpaid()->first(fn ($order) => $order->status === 'pending_payment' && $order->quote === $quote
                && $order->reserved_until?->isFuture());
            if (!$old) throw new CartError('sales_stopped', 409, ['message' => $stop]);
            $open = DB::table('payment_attempts')->where('open_order_id', $old->id)->first();

            return [$old->id, $open ?? $this->attempt($old, $gateway, $locale)];
        }
        $cart = $this->cart->view($owner, $locale, true);
        $state = $cart['lines'] ? $this->checkout->state($user, $cart, $locale) : null;

        $unpaid = $unpaid();
        foreach ($unpaid as $order) {
            if ($order->status === 'checking_payment' && $order->reserved_until?->isFuture()) {
                throw new CartError('payment_checking', 409, ['order' => $order->id]);
            }
            $open = DB::table('payment_attempts')->where('open_order_id', $order->id)->first();
            if ($open && $order->status === 'pending_payment') {
                // The bank page of this very order is still open: send the buyer back to it.
                if ($state && $state['quote'] === $quote && $order->quote === $quote) return [$order->id, $open];
                throw new CartError('payment_open', 409, ['order' => $order->id]);
            }
        }
        if (!$state) throw new CartError('empty');
        if (collect($cart['lines'])->contains('problem', 'stopped')) {
            return ['refused' => 'stopped', 'checkout' => $state];
        }
        // Returned, not thrown, so quantities the cart lowered just now stay saved.
        if ($state['quote'] !== $quote) return ['refused' => 'changed', 'checkout' => $state];
        if ($problem = $state['shipping']['problem']) throw new CartError($problem);

        $order = null;
        foreach ($unpaid->where('status', 'pending_payment') as $old) {
            if (!$order && $old->quote === $quote && $old->reserved_until?->isFuture()) $order = $old;
            else $this->drop($old, $old->reserved_until?->isFuture() ? 'replaced' : null);
        }
        $order ??= $this->create($user, $cart, $state, $locale);

        if ($order->total_toman === 0) {
            $this->complete($order);

            return [$order->id, null];
        }

        return [$order->id, $this->attempt($order, $gateway, $locale)];
    }

    private function attempt(Order $order, ?string $gateway, string $locale): object
    {
        $active = array_column($this->gateways->active($locale), 'key');
        $gateway ??= count($active) === 1 ? $active[0] : null;
        if (!in_array($gateway, $active, true)) throw new CartError('gateway', 422);
        $id = DB::table('payment_attempts')->insertGetId([
            'order_id' => $order->id, 'open_order_id' => $order->id, 'gateway' => $gateway, 'token' => Str::random(40),
            'amount_toman' => $order->total_toman, 'amounts' => json_encode($order->amounts, JSON_THROW_ON_ERROR),
            'created_at' => now(), 'updated_at' => now(),
        ]);

        return DB::table('payment_attempts')->find($id);
    }

    private function create(User $user, array $cart, array $state, string $locale): Order
    {
        $shipping = $state['shipping'];
        $code = $state['code'] && !$state['code']['problem'] ? $state['code'] : null;
        $codeId = $code ? (int) $this->codes->find($code['code'])->id : null;
        $address = $user->marketplaceAddresses()->findOrFail($shipping['address_id']);
        $method = collect($shipping['methods'])->firstWhere('id', $shipping['method_id']);
        $order = $this->writer->write($user, $address, $cart,
            ['method' => $method, 'date' => $shipping['date'], 'slot' => $shipping['slot']],
            $code ? ['id' => $codeId, 'code' => $code['code'], 'discount' => $code['discount']] : null,
            $state['payable'], Carbon::parse($cart['reservation']['expires_at']), $locale, ['quote' => $state['quote']]);

        // The code and the courier time are checked once more under their own locks (F-256, D-14).
        if ($codeId && $this->codes->hold($order->id, $codeId, $cart['basis']) !== $code['discount']) {
            throw new CartError('code_capacity');
        }
        if ($method['kind'] === 'courier' && !$this->shipping->book($order->id, $method['id'], $shipping['date'], $shipping['slot'])) {
            throw new CartError('slot');
        }

        return $order;
    }

    /** Opens the bank page. A session that was already opened is used again. */
    private function open(object $attempt): string
    {
        if ($attempt->url) return $attempt->url;
        $driver = $this->gateways->driver($attempt->gateway);
        try {
            if (!$driver) throw new \RuntimeException('Gateway is not installed.');
            $session = $driver->start((int) $attempt->amount_toman, $attempt->token, url('/api/v1/payments/callback?token='.$attempt->token));
        } catch (\Throwable $error) {
            report($error);
            DB::table('payment_attempts')->where('id', $attempt->id)->update([
                'status' => 'failed', 'open_order_id' => null, 'error' => mb_substr($error->getMessage(), 0, 500),
                'result_at' => now(), 'updated_at' => now(),
            ]);
            $this->gateways->failed($attempt->gateway, $error->getMessage());
            throw new CartError('gateway_unavailable', 502, ['order' => (int) $attempt->order_id]);
        }
        DB::table('payment_attempts')->where('id', $attempt->id)->update([
            'url' => $session['url'], 'gateway_ref' => $session['ref'], 'updated_at' => now(),
        ]);

        return $session['url'];
    }

    /** resolve() for a caller that already holds the buyer's lock. */
    private function settle(int $id, bool $returned = false): void
    {
        $attempt = DB::table('payment_attempts')->find($id);
        if (!$attempt || $attempt->status === 'paid') return;
        $driver = $this->gateways->driver($attempt->gateway);
        if (!$driver) return;
        try {
            $result = $driver->inquire($attempt);
            $this->gateways->worked($attempt->gateway);
        } catch (\Throwable $error) {
            report($error);
            $this->gateways->failed($attempt->gateway, $error->getMessage());
            $result = new GatewayResult('unknown', error: $error->getMessage());
        }
        DB::transaction(fn () => $this->apply($attempt, $result, $returned), 5);
    }

    private function apply(object $read, GatewayResult $result, bool $returned): void
    {
        $order = Order::lockForUpdate()->findOrFail($read->order_id);
        $attempt = DB::table('payment_attempts')->where('id', $read->id)->lockForUpdate()->first();
        if ($attempt->status === 'paid') return;
        $open = in_array($attempt->status, ['open', 'unknown'], true);
        $values = ['updated_at' => now()];
        $write = fn (array $more) => DB::table('payment_attempts')->where('id', $attempt->id)->update($more + $values);

        if (in_array($result->status, ['pending', 'unknown'], true)) {
            if (!$open) return;
            $write(['status' => $result->status === 'unknown' ? 'unknown' : $attempt->status,
                'error' => $result->error ? mb_substr($result->error, 0, 500) : $attempt->error]);
            // No definite answer after the bank, or after the reservation: the order waits for one (F-265).
            if ($order->status === 'pending_payment'
                && ($result->status === 'unknown' || $returned || $order->reserved_until?->isPast())) {
                $order->forceFill(['status' => 'checking_payment'])->save();
            }

            return;
        }

        if ($result->status !== 'paid') {
            if (!$open) return;
            $write(['status' => $result->status === 'cancelled' ? 'cancelled' : 'failed', 'open_order_id' => null,
                'error' => $result->error ? mb_substr($result->error, 0, 500) : null, 'result_at' => now()]);
            if (!in_array($order->status, ['pending_payment', 'checking_payment'], true)) return;
            $waited = $order->status === 'checking_payment';
            $order->forceFill(['status' => 'pending_payment'])->save();
            if ($order->reserved_until?->isPast()) $this->drop($order);
            if ($waited) $this->tell($order, 'payment_result', ['status' => ['fa' => 'ناموفق بود', 'en' => 'unsuccessful']]);

            return;
        }

        // Toman and rial are compared in rial.
        $matches = $result->rials() === (int) $attempt->amount_toman * 10;
        $paidElsewhere = DB::table('payment_attempts')->where('order_id', $order->id)->where('id', '!=', $attempt->id)
            ->where('status', 'paid')->exists();
        $duplicate = $paidElsewhere || in_array($order->status, self::SETTLED, true);
        // A mismatched attempt that was already sent to finance or refund changes only by matching.
        if (!$matches && $attempt->status === 'mismatch') return;
        $write([
            'status' => $matches ? 'paid' : 'mismatch', 'open_order_id' => null,
            'reported_amount' => $result->amount, 'reported_unit' => $result->unit,
            'tracking_code' => $result->tracking, 'error' => null, 'result_at' => now(),
            'duplicate' => $duplicate && $attempt->status !== 'mismatch',
        ]);
        if ($duplicate) {
            if ($attempt->status !== 'mismatch') $this->tellAdmins('admin_payment_review', ['order' => $order->id]);

            return;
        }
        if (!$matches) {
            $order->forceFill(['status' => 'finance_review', 'problem' => 'amount'])->save();
            $this->tellAdmins('admin_payment_review', ['order' => $order->id]);

            return;
        }
        $this->complete($order);
    }

    /** A paid order: goods, code and courier time become final (F-267), or without goods the money goes back. */
    private function complete(Order $order): void
    {
        $snapshot = $order->snapshot;
        $code = $snapshot['code'];
        $delivery = $snapshot['delivery'];
        // The goods the order held for itself become a sale.
        $this->hold->release($order->id);
        $lines = DB::table('order_lines')->where('order_id', $order->id)->orderBy('id')->get();
        // Only missing goods send the money back (F-269).
        if (!$this->cart->sell($order->user_id, $order->id, $lines)) {
            $this->giveBack($order, 'stock');
            $this->tellAdmins('admin_late_payment');

            return;
        }
        // Both only matter for an order that was cancelled before its payment arrived. The buyer keeps
        // the discount that was paid with; a full courier time is agreed again by phone.
        if ($code) $this->codes->retake($order->id, $code['id'], $code['discount']);
        $slotFull = $delivery['kind'] === 'courier' && !$this->shipping->booked($order->id)
            && !$this->shipping->book($order->id, $delivery['method_id'], $delivery['date'], $delivery['slot']['key']);
        if ($slotFull) $this->tellAdmins('admin_slot_full', ['order' => $order->id]);
        // The order keeps its own copy of the print files from the moment it is paid (F-220).
        DB::afterCommit(fn () => rescue(fn () => app(OrderArtwork::class)->freeze($order->id)));
        $this->codes->consume($order->id);
        if (!$order->manual) {
            DB::table('checkout_shipping')->where('user_id', $order->user_id)->update(['date' => null, 'slot' => null, 'discount_code_id' => null]);
        }
        // A pack starts its own design step; the contact details are asked for now (F-281).
        $order->forceFill(['status' => 'paid', 'paid_at' => now(), 'problem' => $slotFull ? 'slot' : null,
            'design_stage' => OrderMoney::hasPack($order->id) ? DesignRequests::CONTACT : null])->save();
        $this->tell($order, 'order_created');
        if ($order->total_toman > 0) $this->tell($order, 'payment_result', ['status' => ['fa' => 'موفق بود', 'en' => 'successful']]);
        $this->tellAdmins('admin_paid', ['order' => $order->id]);
        // Booked after the payment is safely stored; the scheduled run repeats a missed one.
        DB::afterCommit(fn () => rescue(fn () => app(\Modules\Users\Services\Money\Earnings::class)->sync($order->id)));
    }

    private function giveBack(Order $order, string $problem): void
    {
        $this->codes->release($order->id);
        $this->shipping->release($order->id);
        $this->hold->release($order->id);
        $order->forceFill(['status' => 'refund_due', 'problem' => $problem])->save();
        $this->tell($order, 'refund', ['status' => ['fa' => 'در انتظار انجام است', 'en' => 'waiting to be paid']]);
    }

    /** $why tells a choice of the buyer apart from time running out, which needs no reason. */
    private function drop(Order $order, ?string $why = null): void
    {
        $this->codes->release($order->id);
        $this->shipping->release($order->id);
        $this->hold->release($order->id);
        $order->forceFill(['status' => 'cancelled', 'problem' => $why])->save();
    }

    private function hasOpen(int $order): bool
    {
        return DB::table('payment_attempts')->where('open_order_id', $order)->exists();
    }

    /** @return list<int> */
    private function openAttempts(int $user, ?int $order = null): array
    {
        return DB::table('payment_attempts')->join('orders', 'orders.id', 'order_id')->where('orders.user_id', $user)
            ->whereIn('payment_attempts.status', ['open', 'unknown'])
            ->when($order, fn ($q) => $q->where('orders.id', $order))->pluck('payment_attempts.id')->all();
    }

    /** A notice that fails must not undo a payment, so it is sent after the commit. */
    private function tell(Order $order, string $event, array $values = []): void
    {
        $values += ['order' => $order->id, 'amount' => number_format($order->total_toman)];
        DB::afterCommit(fn () => rescue(fn () => NoticePublisher::publish(User::findOrFail($order->user_id), $event, $values)));
    }

    private function tellAdmins(string $event, array $values = []): void
    {
        DB::afterCommit(fn () => rescue(fn () => NoticePublisher::admins($event, $values)));
    }
}
