<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\MarketplaceSettings;
use App\Support\InputText;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\Orders\ManualOrders;
use Modules\Catalog\Services\SalesStop;
use Modules\Users\Support\IranAddressLocations;

/** "Manual order" in the panel's orders (F-379, F-380). */
final class ManualOrderController
{
    public function __construct(private readonly ManualOrders $orders, private readonly Cart $cart) {}

    public function options(IranAddressLocations $locations): JsonResponse
    {
        return $this->answer(fn () => [
            'stopped' => SalesStop::message(),
            'minutes' => (int) MarketplaceSettings::read()['values']['reservation_minutes'],
            'locations' => array_map(fn ($province) => [
                'id' => $province['id'], 'name' => $province['name'],
                'cities' => array_map(fn ($city) => ['id' => $city['id'], 'name' => $city['name']], $province['cities']),
            ], $locations->all()),
        ]);
    }

    public function customers(Request $request): JsonResponse
    {
        $term = (string) $request->validate(['q' => 'required|string|max:80'])['q'];

        return $this->answer(fn () => ['data' => $this->orders->customers($term)]);
    }

    public function customer(int $id): JsonResponse
    {
        return $this->answer(fn () => $this->orders->customer($id));
    }

    public function products(Request $request): JsonResponse
    {
        $term = (string) $request->validate(['q' => 'required|string|max:80'])['q'];

        return $this->answer(fn () => ['data' => $this->orders->products($term)]);
    }

    public function packs(Request $request): JsonResponse
    {
        $term = (string) $request->validate(['q' => 'required|string|max:80'])['q'];

        return $this->answer(fn () => ['data' => $this->orders->packProducts($term)]);
    }

    public function review(Request $request): JsonResponse
    {
        $data = $this->input($request);

        return $this->answer(fn () => $this->orders->review($data));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->input($request, create: true);

        return $this->answer(function () use ($request, $data) {
            $order = $this->orders->create($request->user(), $data);

            return ['id' => $order->id, 'url' => ManualOrders::link($order), 'total' => (int) $order->total_toman,
                'expires_at' => $order->reserved_until->toIso8601ZuluString()];
        });
    }

    private function input(Request $request, bool $create = false): array
    {
        if (is_string($request->input('phone'))) {
            $request->merge(['phone' => preg_replace('/^(\+98|0098|98)(?=9\d{9}$)/', '0', InputText::number($request->input('phone')))]);
        }

        return $request->validate([
            'customer_id' => 'nullable|integer|min:1',
            'phone' => [$create ? 'required_without:customer_id' : 'nullable', 'string', 'regex:/\A09[0-9]{9}\z/'],
            'lines' => 'required|array|list|min:1|max:20',
            'lines.*.product_id' => 'required_without_all:lines.*.project_id,lines.*.pack_id|integer|min:1',
            'lines.*.variant_id' => 'required_without:lines.*.project_id|integer|min:1',
            'lines.*.project_id' => 'nullable|uuid',
            'lines.*.pack_id' => 'nullable|integer|min:1',
            'lines.*.urgent' => 'nullable|boolean',
            'lines.*.quantity' => 'required|integer|between:1,10000',
            'address_id' => 'nullable|integer|min:1',
            'address' => 'nullable|array',
            'method_id' => 'nullable|integer|min:1',
            'date' => 'nullable|date_format:Y-m-d',
            'slot' => 'nullable|string|max:11',
            'identity' => 'nullable|array',
            'locale' => 'nullable|in:fa,en',
        ] + ($create ? ['key' => 'required|uuid', 'expected' => 'required|integer|min:0'] : []));
    }

    private function answer(Closure $action): JsonResponse
    {
        // Ended reservations free their stock before it is counted.
        $this->cart->sweep();
        try {
            $data = $action();
            $status = 200;
        } catch (CartError $error) {
            $data = ['code' => $error->reason] + $error->data;
            $status = $error->status;
        }

        return response()->json($data, $status)->header('Cache-Control', 'private, no-store');
    }
}
