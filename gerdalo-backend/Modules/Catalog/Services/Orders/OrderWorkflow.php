<?php

namespace Modules\Catalog\Services\Orders;

use App\Services\MarketplaceSettings;
use Carbon\CarbonImmutable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\DiscountCodes;
use Modules\Catalog\Services\Shipping;
use Modules\Log\Services\LogService;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;
use Modules\Users\Services\Money\Earnings;

/**
 * The road of a paid order (F-377). Every action locks the order row and checks the status it was
 * decided on, so of two actions at once only the first is recorded and the other sees the new state (F-425).
 */
final class OrderWorkflow
{
    /** Statuses of a paid order, in the order they happen. */
    public const STATUSES = ['paid', 'processing', 'needs_revision', 'preparing', 'shipped', 'delivered'];

    /** A buyer can still cancel before preparation starts (F-305, F-313). */
    public const CANCELLABLE = ['paid', 'processing', 'needs_revision'];

    /** The team can also stop an order being prepared, with a reason (F-391). */
    public const TEAM_CANCELLABLE = ['paid', 'processing', 'needs_revision', 'preparing'];

    /** The reasons a buyer picks from when cancelling. */
    public const CANCEL_REASONS = [
        'changed_mind' => 'از خرید منصرف شدم', 'mistake' => 'سفارش را اشتباه ثبت کردم',
        'late' => 'زمان تحویل طولانی است', 'other' => 'دلیل دیگر',
    ];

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

    /** How long the "did it arrive?" question waits for an answer. */
    public const ANSWER_DAYS = 3;

    /** The days a buyer is reminded of a design to be fixed (F-310). */
    private const REMINDERS = [1 => 3, 2 => 6];

    public function __construct(private readonly Shipping $shipping, private readonly Cart $cart, private readonly DiscountCodes $codes) {}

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
                    'needs_revision' => ['revision_reason' => null, 'revision_asked_at' => null, 'revision_reminders' => 0],
                    'preparing' => ['brief_built_at' => null, 'brief_error' => null],
                    'shipped' => ['shipped_at' => null, 'delivery_asked_at' => null, 'delivery_answer' => null, 'follow_up' => null],
                    'delivered' => ['delivered_at' => null],
                    default => [],
                };
            } else {
                [$required, $to] = self::FORWARD[$action] ?? abort(404);
                if ($from !== $required) throw new OrderConflict($order->status);
                // Printing waits until the design made for the pack is approved (F-377).
                if ($action === 'approve' && DesignJobs::waits($order->id)) {
                    throw ValidationException::withMessages(['design' => 'طرح اختصاصی این سفارش هنوز تأیید نشده است.']);
                }
                if ($action === 'revise') {
                    if (!$reason) throw ValidationException::withMessages(['reason' => 'دلیل را انتخاب کنید یا بنویسید.']);
                    // The art of a ready product was already reviewed in the studio (F-383).
                    if (!DB::table('order_lines')->where('order_id', $order->id)->whereNotNull('project_id')->exists()) {
                        throw ValidationException::withMessages(['reason' => 'این سفارش طرح شخصی ندارد.']);
                    }
                    $values = ['revision_reason' => $reason, 'revision_asked_at' => now(), 'revision_reminders' => 0];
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
            // Sending starts the wait of the designers' share; taking it back stops it (F-385).
            $this->earnings($order);
            LogService::audit($actor, 'orders', "order.$action", ['from' => $from, 'to' => $to], 'order', $order->id);

            if ($action === 'revise') $this->tell($order, 'revision_required', ['reason' => $reason]);
            elseif ($action !== 'back') $this->tell($order, 'order_status', ['status' => self::NAMES[$to]]);
        });
    }

    /**
     * The buyer gives a paid order up: goods go back to stock and the money waits to be returned.
     * $seen is the fee the buyer confirmed; a different one has to be confirmed again (F-313).
     */
    public function cancel(int $id, User $buyer, string $reason, int $seen): Order
    {
        return $this->locked($id, function (Order $order) use ($buyer, $reason, $seen) {
            if ((int) $order->user_id !== (int) $buyer->id) throw new CartError('missing', 404);
            if (!in_array($order->status, self::CANCELLABLE, true)) throw new OrderConflict($order->status);
            if (OrderMoney::hasPack($order->id)) throw new CartError('pack');
            $paid = OrderMoney::paid($order);
            $fee = OrderMoney::fee($paid);
            if ($fee !== $seen) throw new CartError('fee_changed', 409, ['fee' => $fee]);
            $this->stop($order, null, $reason, $paid, $fee, true);
        });
    }

    /** The team gives an order up; no fee. A pack order is the general manager's decision (F-387). */
    public function cancelByTeam(int $id, User $actor, string $from, string $reason, bool $restock): Order
    {
        return $this->locked($id, function (Order $order) use ($actor, $from, $reason, $restock) {
            if ($order->status !== $from || !in_array($from, self::TEAM_CANCELLABLE, true)) throw new OrderConflict($order->status);
            // Goods not yet printed always return; printed ones only when the team says so.
            $this->stop($order, $actor, $reason, OrderMoney::paid($order), 0, $from !== 'preparing' || $restock);
        });
    }

    /** The money was sent back: the amount, its day and the bank's number (F-391). */
    public function refunded(int $id, User $actor, int $amount, string $date, string $reference, ?string $reason): Order
    {
        return $this->locked($id, function (Order $order) use ($actor, $amount, $date, $reference, $reason) {
            if ($order->status !== 'refund_due') throw new OrderConflict($order->status);
            $file = OrderMoney::refund($order);
            if ($amount > $file['paid']) {
                throw ValidationException::withMessages(['amount' => 'مبلغ بازگشتی از مبلغ پرداختی ('.number_format($file['paid']).' تومان) بیشتر نمی‌شود.']);
            }
            if ($amount !== $file['amount'] && !$reason) {
                throw ValidationException::withMessages(['reason' => 'برای تغییر مبلغ محاسبه‌شده، دلیل را بنویسید.']);
            }
            $order->forceFill(['status' => 'refunded', 'refund_toman' => $amount, 'refunded_at' => $date,
                'refund_reference' => $reference, 'refund_note' => $amount !== $file['amount'] ? $reason : null])->save();
            $this->record($order, $actor, 'refunded', 'refund_due', 'refunded',
                number_format($amount)." تومان، پیگیری $reference".($amount !== $file['amount'] ? "، $reason" : ''));
            LogService::audit($actor, 'orders', 'order.refunded', ['calculated' => $file['amount'], 'amount' => $amount], 'order', $order->id);
            $this->tell($order, 'refund', ['amount' => number_format($amount), 'status' => ['fa' => 'انجام شد', 'en' => 'sent']]);
        });
    }

    /** A new design takes a waiting order back to review; $change swaps the files under the same lock. */
    public function revised(int $id, User $buyer, \Closure $change): Order
    {
        return $this->locked($id, function (Order $order) use ($buyer, $change) {
            if ((int) $order->user_id !== (int) $buyer->id) throw new CartError('missing', 404);
            if ($order->status !== 'needs_revision') throw new OrderConflict($order->status);
            $change($order);
            $order->forceFill(['status' => 'processing', 'revision_reason' => null, 'revision_asked_at' => null, 'revision_reminders' => 0])->save();
            $this->record($order, null, 'revised', 'needs_revision', 'processing');
            $this->tell($order, 'order_status', ['status' => self::NAMES['processing']]);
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
        $this->remind();
        $days = (int) MarketplaceSettings::read()['values']['delivery_days'];
        $ask = Order::where('status', 'shipped')->whereNull('delivery_asked_at')
            ->where('shipped_at', '<=', now()->subDays($days))->limit(100)->pluck('id');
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

    /** Days three and six remind the buyer; after the last day the team decides (F-310). */
    private function remind(): void
    {
        $limit = (int) MarketplaceSettings::read()['values']['revision_days'];
        $steps = array_filter(self::REMINDERS, fn ($day) => $day < $limit) + [3 => $limit];
        foreach ($steps as $step => $day) {
            $due = Order::where('status', 'needs_revision')->where('revision_reminders', '<', $step)
                ->where('revision_asked_at', '<=', now()->subDays($day))->limit(100)->pluck('id');
            foreach ($due as $id) {
                rescue(fn () => $this->locked($id, function (Order $order) use ($step, $day, $limit) {
                    if ($order->status !== 'needs_revision' || $order->revision_reminders >= $step) return;
                    // A run that was missed sends only the latest message.
                    if ($step < 3 && Carbon::parse($order->revision_asked_at)->lte(now()->subDays($limit))) return;
                    $order->forceFill(['revision_reminders' => $step])->save();
                    if ($step === 3) $this->tellAdmins('admin_revision_overdue', $order);
                    else $this->tell($order, 'revision_reminder', ['days' => $limit - $day]);
                }));
            }
        }
    }

    private function stop(Order $order, ?User $actor, string $reason, int $paid, int $fee, bool $restock): void
    {
        $from = $order->status;
        if ($restock) $this->cart->takeBack($order->user_id, $order->id);
        $this->shipping->release($order->id);
        $this->codes->free($order->id);
        DesignJobs::close($order->id);
        $refund = max(0, $paid - $fee);
        $to = $refund ? 'refund_due' : 'cancelled';
        $order->forceFill(['status' => $to, 'problem' => $actor ? 'team' : 'buyer', 'cancel_reason' => $reason,
            'cancel_fee' => $fee, 'refund_toman' => $refund])->save();
        $this->record($order, $actor, 'cancel', $from, $to, $reason);
        $this->earnings($order);
        if ($actor) LogService::audit($actor, 'orders', 'order.cancel', ['from' => $from, 'restock' => $restock], 'order', $order->id);
        $this->tell($order, 'order_cancelled');
        if ($refund) {
            $this->tell($order, 'refund', ['amount' => number_format($refund), 'status' => ['fa' => 'در انتظار انجام است', 'en' => 'waiting to be paid']]);
        }
    }

    private function earnings(Order $order): void
    {
        app(Earnings::class)->sync($order->id);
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
