<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\Payment\Gateways;
use Modules\Users\Models\User;

/** The final review before paying: shipping choices, the discount code and the payable amount (F-255). */
final class Checkout
{
    public function __construct(
        private readonly Shipping $shipping,
        private readonly DiscountCodes $codes,
        private readonly Gateways $gateways,
    ) {}

    /** @param array $cart the cart as Cart::show() presents it, with its discount basis */
    public function state(User $user, array $cart, string $locale): array
    {
        $shipping = $this->shipping->state($user, $cart, $locale);
        $id = DB::table('checkout_shipping')->where('user_id', $user->id)->value('discount_code_id');
        $code = null;
        if ($id) {
            $row = DB::table('discount_codes')->find($id);
            // A code that stopped fitting stays on screen with its reason, and takes nothing off.
            try {
                $code = ['code' => $row->code, 'discount' => $this->codes->amount($row, $cart['basis'], $this->own($user, $row->id)), 'problem' => null];
            } catch (CartError $error) {
                $code = ['code' => $row->code, 'discount' => 0, 'problem' => $error->reason];
            }
        }

        $state = [
            'shipping' => $shipping,
            'code' => $code,
            'original' => (int) $cart['summary']['original'],
            'product_discount' => (int) $cart['summary']['discount'],
            'packs' => $cart['packs'],
            'payable' => $shipping['total'] - ($code['discount'] ?? 0),
        ];

        return $state + ['quote' => $this->quote($user, $cart, $state), 'gateways' => $this->gateways->active($locale)];
    }

    public function apply(User $user, array $cart, string $code, string $locale): array
    {
        $row = $this->codes->find($code);
        $this->codes->amount($row, $cart['basis'], $this->own($user, $row?->id));
        DB::table('checkout_shipping')->updateOrInsert(['user_id' => $user->id], ['discount_code_id' => $row->id]);

        return $this->state($user, $cart, $locale);
    }

    public function remove(User $user, array $cart, string $locale): array
    {
        DB::table('checkout_shipping')->where('user_id', $user->id)->update(['discount_code_id' => null]);

        return $this->state($user, $cart, $locale);
    }

    /** The code place this buyer's unpaid order holds; paying again replaces it, so it is not "taken". */
    private function own(User $user, ?int $code): array
    {
        $held = DB::table('discount_code_uses')->join('orders', 'orders.id', 'order_id')->where('code_id', $code)
            ->where('orders.user_id', $user->id)->where('orders.status', 'pending_payment')->where('orders.manual', false)->whereNotNull('quote')->whereNull('consumed_at')
            ->selectRaw('count(*) as places, coalesce(sum(amount_toman), 0) as amount')->first();

        return [(int) $held->places, (int) $held->amount];
    }

    /**
     * A mark of everything the buyer sees before paying. Paying sends it back, so any change of
     * goods, prices, address, delivery or code has to be confirmed again (F-261).
     */
    private function quote(User $user, array $cart, array $state): string
    {
        $revisions = DB::table('cart_lines')->where('user_id', $user->id)->pluck('print_revision', 'id');
        $shipping = $state['shipping'];
        $address = $shipping['address_id']
            ? DB::table('marketplace_addresses')->where('id', $shipping['address_id'])->first() : null;

        return hash('sha256', json_encode([
            array_map(fn ($line) => [$line['id'], $line['variant_id'], $line['product_id'], $line['quantity'],
                $line['total'] ?? null, $line['problem'], $revisions[$line['id']] ?? null], $cart['lines']),
            $address, $shipping['method_id'], $shipping['date'], $shipping['slot'], $shipping['shipping'],
            $state['code']['code'] ?? null, $state['code']['discount'] ?? 0, $state['payable'],
            array_map(fn ($pack) => [$pack['key'], $pack['price'], $pack['urgent_fee']], $state['packs']),
        ], JSON_THROW_ON_ERROR));
    }
}
