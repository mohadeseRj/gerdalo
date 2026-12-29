<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Modules\Users\Models\User;

/** The final review before paying: shipping choices, the discount code and the payable amount (F-255). */
final class Checkout
{
    public function __construct(private readonly Shipping $shipping, private readonly DiscountCodes $codes) {}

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
                $code = ['code' => $row->code, 'discount' => $this->codes->amount($row, $cart['basis']), 'problem' => null];
            } catch (CartError $error) {
                $code = ['code' => $row->code, 'discount' => 0, 'problem' => $error->reason];
            }
        }

        return [
            'shipping' => $shipping,
            'code' => $code,
            'original' => (int) $cart['summary']['original'],
            'product_discount' => (int) $cart['summary']['discount'],
            'payable' => $shipping['total'] - ($code['discount'] ?? 0),
        ];
    }

    public function apply(User $user, array $cart, string $code, string $locale): array
    {
        $row = $this->codes->find($code);
        $this->codes->amount($row, $cart['basis']);
        DB::table('checkout_shipping')->updateOrInsert(['user_id' => $user->id], ['discount_code_id' => $row->id]);

        return $this->state($user, $cart, $locale);
    }

    public function remove(User $user, array $cart, string $locale): array
    {
        DB::table('checkout_shipping')->where('user_id', $user->id)->update(['discount_code_id' => null]);

        return $this->state($user, $cart, $locale);
    }
}
