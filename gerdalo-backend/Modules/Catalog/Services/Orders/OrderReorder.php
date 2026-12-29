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
            // Ordering a custom design again comes with "my designs"; it must not buy a pack twice (F-293).
            $reason = empty(json_decode($line->pricing, true)['row']['pack'])
                ? $this->cart->again(CartOwner::user($buyer->id), $line, $locale) : 'custom';
            if ($reason === null) {
                $added++;
                continue;
            }
            $label = json_decode($line->label, true);
            $unavailable[] = ['name' => ($label[$locale] ?? $label['fa'])['name'] ?? '', 'reason' => $reason];
        }

        return compact('added', 'unavailable');
    }
}
