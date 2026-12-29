<?php

namespace Modules\Catalog\Services\Orders;

use App\Services\MarketplaceSettings;
use Brick\Math\BigRational;
use Brick\Math\RoundingMode;
use Illuminate\Support\Facades\DB;
use Modules\Users\Models\Order;

/** What was paid for one order, what cancelling costs and what goes back (F-313, F-391). */
final class OrderMoney
{
    /** The toman the gateway really took; money paid twice is returned on its own by finance. */
    public static function paid(Order $order): int
    {
        $attempts = DB::table('payment_attempts')->where('order_id', $order->id)->get();
        // An order without any attempt was paid without a gateway.
        if ($attempts->isEmpty()) return $order->paid_at ? (int) $order->total_toman : 0;

        return (int) $attempts->whereIn('status', ['paid', 'mismatch'])->where('duplicate', false)->sum(fn ($attempt) => match (true) {
            $attempt->reported_amount === null => (int) $attempt->amount_toman,
            $attempt->reported_unit === 'IRT' => (int) $attempt->reported_amount,
            default => intdiv((int) $attempt->reported_amount, 10),
        });
    }

    /** A percent of the paid amount or a fixed sum, never more than what was paid. */
    public static function fee(int $paid): int
    {
        $values = MarketplaceSettings::read()['values'];
        $amount = BigRational::of((string) ($values['cancellation_amount'] ?: 0));
        if ($values['cancellation_type'] === 'percent') $amount = $amount->multipliedBy($paid)->dividedBy(100);

        return min($paid, max(0, $amount->toScale(0, RoundingMode::HalfUp)->toInt()));
    }

    /** The refund file of an order; null when no money has to move. */
    public static function refund(Order $order): ?array
    {
        if (!in_array($order->status, ['refund_due', 'refunded'], true)) return null;
        $paid = self::paid($order);
        $fee = (int) $order->cancel_fee;

        return [
            'status' => $order->status, 'paid' => $paid, 'fee' => $fee,
            'amount' => $order->refund_toman === null ? max(0, $paid - $fee) : (int) $order->refund_toman,
            'date' => $order->refunded_at ? substr((string) $order->refunded_at, 0, 10) : null,
            'reference' => $order->refund_reference,
        ];
    }

    /** An order with a design pack cannot be given up by the buyer once it is paid. */
    public static function hasPack(int $order): bool
    {
        return DB::table('order_lines')->where('order_id', $order)->pluck('pricing')
            ->contains(fn ($pricing) => !empty(json_decode($pricing, true)['row']['pack']));
    }
}
