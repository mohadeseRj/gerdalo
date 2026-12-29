<?php

namespace Modules\Catalog\Services\Orders;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartOwner;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;

/** "Order again": one of each thing that can still be sold, at today's price (F-314). */
final class OrderReorder
{
    public function __construct(private readonly Cart $cart) {}

    /** @return array{added: int, unavailable: list<array{name: string, reason: string}>} */
    public function toCart(Order $order, User $buyer, string $locale): array
    {
        $added = 0;
        $unavailable = [];
        foreach (DB::table('order_lines')->where('order_id', $order->id)->orderBy('id')->get() as $line) {
            // A custom design is ordered again from its approved version, without a second pack (F-293).
            if ($line->pack_id) $line->design_version_id = $this->approved($order, $line);
            $reason = $line->pack_id && !$line->design_version_id
                ? 'custom' : $this->cart->again(CartOwner::user($buyer->id), $line, $locale);
            if ($reason === null) {
                $added++;
                continue;
            }
            $label = json_decode($line->label, true);
            $unavailable[] = ['name' => ($label[$locale] ?? $label['fa'])['name'] ?? '', 'reason' => $reason];
        }

        return compact('added', 'unavailable');
    }

    private function approved(Order $order, object $line): ?int
    {
        $key = json_decode($line->pricing, true)['pack']['key'] ?? null;

        return DB::table('design_jobs')->where('order_id', $order->id)->where('pack_key', $key)->value('approved_version_id');
    }
}
