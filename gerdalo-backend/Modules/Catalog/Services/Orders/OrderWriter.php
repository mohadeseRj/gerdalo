<?php

namespace Modules\Catalog\Services\Orders;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Users\Models\MarketplaceAddress;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Modules\Users\Support\IranAddressLocations;

/** Writes an order and its lines, the same way for the site and for the team (F-267, F-380). */
final class OrderWriter
{
    public function __construct(private readonly IranAddressLocations $locations) {}

    /**
     * Runs inside the caller's transaction while the cart lines still exist.
     *
     * @param array $cart Cart::view() with its basis
     * @param array $delivery the chosen method as Shipping presents it, with date and slot key
     * @param array{id: int, code: string, discount: int}|null $code
     * @param array<string, mixed> $columns further order columns
     */
    public function write(User $user, MarketplaceAddress $address, array $cart, array $delivery, ?array $code, int $payable,
        Carbon $until, string $locale, array $columns): Order
    {
        $details = $address->details;
        $province = collect($this->locations->all())->firstWhere('id', $address->province_id);
        $city = collect($province['cities'] ?? [])->firstWhere('id', $address->city_id);
        ['method' => $method, 'date' => $date, 'slot' => $slotKey] = $delivery;
        $names = DB::table('shipping_methods')->where('id', $method['id'])->first(['name_fa', 'name_en']);
        $slot = collect($method['days'])->firstWhere('date', $date);
        $slot = collect($slot['slots'] ?? [])->firstWhere('key', $slotKey);
        $other = !empty($details['recipient_is_other']);
        $goods = (int) $cart['summary']['total'];
        // Names and prices are kept with the order; a later change of a pack leaves it as it is (F-401).
        $packs = array_map(function (array $pack) {
            $row = DB::table('design_packs')->find($pack['id']);

            return ['key' => $pack['key'], 'id' => $pack['id'], 'name' => ['fa' => $row->name_fa, 'en' => $row->name_en],
                'price' => $pack['price'], 'urgent' => $pack['urgent'], 'urgent_fee' => $pack['urgent_fee']];
        }, $cart['packs']);

        $order = new Order;
        $order->forceFill($columns + [
            'user_id' => $user->id, 'status' => 'pending_payment', 'total_toman' => $payable,
            'locale' => $locale, 'reserved_until' => $until, 'due_date' => $date ?? $method['to'],
            'urgent' => in_array(true, array_column($packs, 'urgent'), true),
            'amounts' => [
                'goods' => $goods, 'original' => (int) $cart['summary']['original'],
                'product_discount' => (int) $cart['summary']['discount'],
                'code_discount' => $code['discount'] ?? 0, 'shipping' => $method['cost'], 'payable' => $payable,
            ] + ($packs ? ['packs' => (int) $cart['summary']['packs'], 'urgent' => (int) $cart['summary']['urgent']] : []),
            'snapshot' => [
                'recipient' => [
                    'name' => $other ? ($details['recipient_name'] ?? '') : trim($user->first_name.' '.$user->last_name),
                    'phone' => $other ? ($details['recipient_phone'] ?? null) : $user->phone,
                ],
                'address' => [
                    'id' => $address->id, 'province' => array_diff_key($province ?? [], ['cities' => 1]), 'city' => $city,
                ] + array_intersect_key($details, array_flip(['address_line', 'postal_code', 'plate', 'unit', 'no_plate', 'latitude', 'longitude'])),
                'delivery' => [
                    'method_id' => $method['id'], 'kind' => $method['kind'], 'name' => ['fa' => $names->name_fa, 'en' => $names->name_en],
                    'from' => $method['from'], 'to' => $method['to'], 'date' => $date,
                    'slot' => $slot ? ['key' => $slot['key'], 'from' => $slot['from'], 'to' => $slot['to']] : null,
                ],
                'code' => $code,
            ] + ($packs ? ['packs' => $packs] : []),
        ])->save();

        foreach ($cart['lines'] as $line) {
            $stored = DB::table('cart_lines')->where('id', $line['id'])->first();
            $pricing = $cart['pricing'][$line['id']];
            $product = $stored->product_id ? DB::table('products')->find($stored->product_id) : null;
            $source = $product ? OrderArtwork::source($product, $pricing['source_variant']) : null;
            DB::table('order_lines')->insert([
                'order_id' => $order->id, 'cart_line_id' => $stored->id, 'variant_id' => $stored->variant_id,
                'source_variant_id' => $pricing['source_variant'], 'product_id' => $stored->product_id,
                'project_id' => $stored->project_id, 'print_revision' => $stored->print_revision, 'design' => $stored->design,
                'label' => $stored->label, 'quantity' => $line['quantity'], 'unit_toman' => $line['unit'],
                'original_toman' => $line['original_total'], 'total_toman' => $line['total'],
                'pricing' => json_encode($pricing, JSON_THROW_ON_ERROR),
                'print_source' => $source ? json_encode($source, JSON_THROW_ON_ERROR) : null,
                'pack_id' => $stored->pack_id, 'design_version_id' => $stored->design_version_id,
            ]);
        }

        return $order;
    }
}
