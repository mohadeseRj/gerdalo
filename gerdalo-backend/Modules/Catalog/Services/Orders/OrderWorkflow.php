<?php

namespace Modules\Catalog\Services\Orders;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\Shipping;
use Modules\Log\Services\LogService;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;

/**
 * The road of a paid order (F-377). Every action locks the order row and checks the status it was
 * decided on, so of two actions at once only the first is recorded and the other sees the new state (F-425).
 */
final class OrderWorkflow
{
    /** Statuses of a paid order, in the order they happen. */
    public const STATUSES = ['paid', 'processing', 'needs_revision', 'preparing', 'shipped', 'delivered'];

    /** A buyer can still cancel before preparation starts (F-305, F-313). */
    private const CANCELLABLE = ['paid', 'processing', 'needs_revision'];

    private const FORWARD = [
        'start' => ['paid', 'processing'],
        'approve' => ['processing', 'preparing'],
        'revise' => ['processing', 'needs_revision'],
        'ship' => ['preparing', 'shipped'],
        'deliver' => ['shipped', 'delivered'],
    ];

    private const BACK = [
        'processing' => 'paid', 'needs_revision' => 'processing', 'preparing' => 'processing',
        'shipped' => 'preparing', 'delivered' => 'shipped',
    ];

    private const NAMES = [
        'paid' => ['fa' => 'پرداخت‌شده', 'en' => 'paid'],
        'processing' => ['fa' => 'در حال پردازش', 'en' => 'being processed'],
        'preparing' => ['fa' => 'در حال آماده‌سازی', 'en' => 'being prepared'],
        'shipped' => ['fa' => 'ارسال‌شده', 'en' => 'sent'],
        'delivered' => ['fa' => 'تحویل‌شده', 'en' => 'delivered'],
    ];

    /** Days after sending before the buyer is asked, and how long the question waits for an answer. */
    public const ASK_AFTER_DAYS = 10;

    public const ANSWER_DAYS = 3;

    public function __construct(private readonly Shipping $shipping, private readonly Cart $cart) {}

    /**
     * @param array{reason?: ?string, tracking?: ?string} $data
     * @throws OrderConflict when the order is no longer in $from
     */
    public function act(int $id, string $action, string $from, User $actor, array $data = []): Order
    {
        return $this->locked($id, function (Order $order) use ($action, $from, $actor, $data) {
            if ($order->status !== $from) throw new OrderConflict($order->status);
            $reason = trim((string) ($data['reason'] ?? '')) ?: null;
            $values = [];
            if ($action === 'back') {
                $to = self::BACK[$from] ?? null;
                if (!$to) throw new OrderConflict($order->status);
                if (!$reason) throw ValidationException::withMessages(['reason' => 'دلیل برگشت وضعیت را بنویسید.']);
                $values = match ($from) {
                    'needs_revision' => ['revision_reason' => null],
                    'preparing' => ['brief_built_at' => null, 'brief_error' => null],
                    'shipped' => ['shipped_at' => null, 'delivery_asked_at' => null, 'delivery_answer' => null, 'follow_up' => null],
                    'delivered' => ['delivered_at' => null],
                    default => [],
                };
            } else {
                [$required, $to] = self::FORWARD[$action] ?? abort(404);
                if ($from !== $required) throw new OrderConflict($order->status);
                if ($action === 'revise') {
                    if (!$reason) throw ValidationException::withMessages(['reason' => 'دلیل را انتخاب کنید یا بنویسید.']);
                    // The art of a ready product was already reviewed in the studio (F-383).
                    if (!DB::table('order_lines')->where('order_id', $order->id)->whereNotNull('project_id')->exists()) {
                        throw ValidationException::withMessages(['reason' => 'این سفارش طرح شخصی ندارد.']);
                    }
                    $values = ['revision_reason' => $reason];
                }
                if ($action === 'ship') {
                    $code = trim((string) ($data['tracking'] ?? '')) ?: null;
                    if (($order->snapshot['delivery']['kind'] ?? null) === 'post' && !$code) {
                        throw ValidationException::withMessages(['tracking' => 'برای پست، کد رهگیری الزامی است.']);
                    }
                    $values = ['tracking_code' => $code, 'shipped_at' => now()];
                }
                if ($action === 'deliver') $values = ['delivered_at' => now(), 'follow_up' => null];
            }
            $order->forceFill(['status' => $to] + $values)->save();
            $this->record($order, $actor, $action, $from, $to, $reason ?? ($values['tracking_code'] ?? null));
            LogService::audit($actor, 'orders', "order.$action", ['from' => $from, 'to' => $to], 'order', $order->id);

            if ($action === 'revise') $this->tell($order, 'revision_required', ['reason' => $reason]);
            elseif ($action !== 'back') $this->tell($order, 'order_status', ['status' => self::NAMES[$to]]);
        });
    }

    /** The buyer gives a paid order up: goods go back to stock and the money waits to be returned. */
    public function cancel(int $id, User $buyer, ?string $reason = null): Order
    {
        return $this->locked($id, function (Order $order) use ($buyer, $reason) {
            if ((int) $order->user_id !== (int) $buyer->id) throw new CartError('missing', 404);
            if (!in_array($order->status, self::CANCELLABLE, true)) throw new OrderConflict($order->status);
            $from = $order->status;
            $this->cart->takeBack($buyer->id, $order->id);
            $this->shipping->release($order->id);
            $order->forceFill(['status' => 'refund_due', 'problem' => 'buyer'])->save();
            $this->record($order, null, 'cancel', $from, 'refund_due', $reason);
            $this->tell($order, 'order_cancelled');
        });
    }

    /** "Did the parcel arrive?" or the buyer's own "I received it" (F-309). */
    public function received(int $id, User $buyer, bool $arrived): Order
    {
        return $this->locked($id, function (Order $order) use ($buyer, $arrived) {
            if ((int) $order->user_id !== (int) $buyer->id) throw new CartError('missing', 404);
            if ($order->status !== 'shipped') throw new OrderConflict($order->status);
            if ($arrived) {
                $order->forceFill(['status' => 'delivered', 'delivered_at' => now(), 'delivery_answer' => 'yes', 'follow_up' => null])->save();
                $this->record($order, null, 'received', 'shipped', 'delivered');

                return;
            }
            if ($order->delivery_answer === 'no') return;
            $order->forceFill(['delivery_answer' => 'no', 'follow_up' => 'open'])->save();
            $this->record($order, null, 'not_received');
            $this->tellAdmins('admin_delivery', $order);
        });
    }

    public function note(int $id, User $actor, string $body): Order
    {
        return $this->locked($id, fn (Order $order) => $this->record($order, $actor, 'note', body: $body));
    }

    /** What the team learned about a parcel without an answer; the order leaves the follow-up list. */
    public function followUp(int $id, User $actor, string $body): Order
    {
        return $this->locked($id, function (Order $order) use ($actor, $body) {
            if ($order->status !== 'shipped') throw new OrderConflict($order->status);
            $order->forceFill(['follow_up' => null])->save();
            $this->record($order, $actor, 'follow_up', body: $body);
        });
    }

    public function printer(int $id, User $actor, ?int $printer): Order
    {
        return $this->locked($id, function (Order $order) use ($actor, $printer) {
            $this->paid($order);
            if ((int) $order->printer_id === (int) $printer) return;
            $names = DB::table('printers')->whereIn('id', array_filter([$order->printer_id, $printer]))->pluck('name', 'id');
            if ($printer && !$names->has($printer)) throw ValidationException::withMessages(['printer_id' => 'چاپخانه پیدا نشد.']);
            $before = $names[$order->printer_id] ?? null;
            $order->forceFill(['printer_id' => $printer])->save();
            $this->record($order, $actor, 'printer', body: ($before ?? '—').' ← '.($names[$printer] ?? '—'));
        });
    }

    /** A new address in the same city, asked for by the buyer before the parcel leaves (F-378). */
    public function address(int $id, User $actor, array $address): Order
    {
        return $this->locked($id, function (Order $order) use ($actor, $address) {
            if (!in_array($order->status, ['paid', 'processing', 'needs_revision', 'preparing'], true)) {
                throw new OrderConflict($order->status);
            }
            $snapshot = $order->snapshot;
            $snapshot['address_history'][] = ['recipient' => $snapshot['recipient'], 'address' => $snapshot['address']];
            $snapshot['recipient'] = ['name' => $address['recipient_name'], 'phone' => $address['recipient_phone']];
            // Province and city are not among the changeable fields, so the fee stays right.
            $snapshot['address'] = array_merge($snapshot['address'], [
                'address_line' => $address['address_line'], 'postal_code' => $address['postal_code'] ?? null,
                'plate' => $address['plate'] ?? null, 'unit' => $address['unit'] ?? null,
            ]);
            // The map point belonged to the old line.
            unset($snapshot['address']['latitude'], $snapshot['address']['longitude']);
            $order->forceFill(['snapshot' => $snapshot])->save();
            // Addresses are stored encrypted on the order only; the history just says that one changed.
            $this->record($order, $actor, 'address');
        });
    }

    /** The courier time agreed by phone when the paid one was full. */
    public function reschedule(int $id, User $actor, string $date, string $slot): Order
    {
        return $this->locked($id, function (Order $order) use ($actor, $date, $slot) {
            $this->paid($order);
            $snapshot = $order->snapshot;
            $delivery = $snapshot['delivery'];
            if ($delivery['kind'] !== 'courier' || in_array($order->status, ['shipped', 'delivered'], true)) {
                throw new OrderConflict($order->status);
            }
            $method = DB::table('shipping_methods')->where('id', $delivery['method_id'])->first();
            $time = collect(json_decode($method?->slots ?? '[]', true))->firstWhere('key', $slot);
            $day = CarbonImmutable::parse($date, 'Asia/Tehran');
            if (!$time || $date < CarbonImmutable::now('Asia/Tehran')->toDateString()
                || !in_array($day->dayOfWeekIso, json_decode($method->weekdays ?? '[]', true))) {
                throw ValidationException::withMessages(['slot' => 'این روز و بازه برای پیک باز نیست.']);
            }
            $this->shipping->release($order->id);
            if (!$this->shipping->book($order->id, $delivery['method_id'], $date, $slot)) {
                throw ValidationException::withMessages(['slot' => 'ظرفیت این بازه پر است.']);
            }
            $snapshot['delivery']['date'] = $date;
            $snapshot['delivery']['slot'] = ['key' => $slot, 'from' => $time['from'], 'to' => $time['to']];
            $order->forceFill(['snapshot' => $snapshot, 'due_date' => $date,
                'problem' => $order->problem === 'slot' ? null : $order->problem])->save();
            $this->record($order, $actor, 'reschedule', body: "$date {$time['from']}-{$time['to']}");
        });
    }

    /** Scheduled: asks about old parcels and hands the unanswered ones to the team. */
    public function sweep(): void
    {
        $ask = Order::where('status', 'shipped')->whereNull('delivery_asked_at')
            ->where('shipped_at', '<=', now()->subDays(self::ASK_AFTER_DAYS))->limit(100)->pluck('id');
        foreach ($ask as $id) {
            rescue(fn () => $this->locked($id, function (Order $order) {
                if ($order->status !== 'shipped' || $order->delivery_asked_at) return;
                $order->forceFill(['delivery_asked_at' => now()])->save();
                $this->tell($order, 'delivery_check');
            }));
        }
        $silent = Order::where('status', 'shipped')->whereNull('delivery_answer')
            ->where('delivery_asked_at', '<=', now()->subDays(self::ANSWER_DAYS))
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('order_events')->whereColumn('order_id', 'orders.id')
                ->where('type', 'unanswered')->whereColumn('order_events.created_at', '>=', 'orders.delivery_asked_at'))
            ->limit(100)->pluck('id');
        foreach ($silent as $id) {
            rescue(fn () => $this->locked($id, function (Order $order) {
                if ($order->status !== 'shipped' || $order->delivery_answer) return;
                $order->forceFill(['follow_up' => 'open'])->save();
                $this->record($order, null, 'unanswered');
                $this->tellAdmins('admin_delivery', $order);
            }));
        }
    }

    private function locked(int $id, \Closure $change): Order
    {
        return DB::transaction(function () use ($id, $change) {
            $order = Order::whereNotNull('quote')->lockForUpdate()->find($id);
            if (!$order) throw new CartError('missing', 404);
            $change($order);

            return $order;
        }, 5);
    }

    private function paid(Order $order): void
    {
        if (!in_array($order->status, self::STATUSES, true)) throw new OrderConflict($order->status);
    }

    private function record(Order $order, ?User $actor, string $type, ?string $from = null, ?string $to = null, ?string $body = null): void
    {
        DB::table('order_events')->insert([
            'order_id' => $order->id, 'actor_id' => $actor?->id,
            'actor_name' => $actor ? (trim($actor->first_name.' '.$actor->last_name) ?: $actor->email) : null,
            'type' => $type, 'from_status' => $from, 'to_status' => $to, 'body' => $body, 'created_at' => now(),
        ]);
    }

    private function tell(Order $order, string $event, array $values = []): void
    {
        $values += ['order' => $order->id, 'amount' => number_format($order->total_toman)];
        DB::afterCommit(fn () => rescue(fn () => NoticePublisher::publish(User::findOrFail($order->user_id), $event, $values)));
    }

    private function tellAdmins(string $event, Order $order): void
    {
        DB::afterCommit(fn () => rescue(fn () => NoticePublisher::admins($event, ['order' => $order->id])));
    }
}
