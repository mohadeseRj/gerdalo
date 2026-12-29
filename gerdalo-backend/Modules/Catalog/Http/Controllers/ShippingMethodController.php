<?php

namespace Modules\Catalog\Http\Controllers;

use App\Support\InputText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Log\Services\LogService;
use Modules\Users\Support\IranAddressLocations;

/** Shipping methods in the panel (F-253, F-420); holidays stay in the general settings. */
final class ShippingMethodController
{
    public function index(Request $request, IranAddressLocations $locations): JsonResponse
    {
        return response()->json([
            'methods' => DB::table('shipping_methods')->orderBy('id')->get()->map($this->present(...)),
            'locations' => array_map(fn ($province) => [
                'id' => $province['id'], 'name' => $province['name'],
                'cities' => array_map(fn ($city) => ['id' => $city['id'], 'name' => $city['name']], $province['cities']),
            ], $locations->all()),
            'editable' => $request->user()->can('settings.update'),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function save(Request $request, IranAddressLocations $locations, ?int $id = null): JsonResponse
    {
        foreach (['cost', 'free_from', 'days_min', 'days_max'] as $field) {
            $value = $request->input($field);
            if (is_string($value)) $request->merge([$field => InputText::number($value) === '' ? null : InputText::number($value)]);
        }
        $courier = $request->input('kind') === 'courier';
        $cities = collect($locations->all())->pluck('cities')->collapse()->pluck('id')->all();
        $data = $request->validate([
            'kind' => 'required|in:post,courier',
            'name_fa' => 'required|string|max:100',
            'name_en' => 'required|string|max:100',
            'cities' => 'present|nullable|array|list|min:1',
            'cities.*' => ['integer', 'distinct', Rule::in($cities)],
            'cost' => 'required|integer|min:0|max:9007199254740991',
            'free_from' => 'present|nullable|integer|min:0|max:9007199254740991',
            'days_min' => 'required|integer|between:0,60',
            'days_max' => $courier ? 'nullable' : 'required|integer|between:0,60|gte:days_min',
            'weekdays' => $courier ? 'required|array|list|min:1' : 'nullable',
            'weekdays.*' => 'integer|between:1,7|distinct',
            'slots' => $courier ? 'required|array|list|min:1|max:12' : 'nullable',
            'slots.*.from' => 'required|date_format:H:i',
            'slots.*.to' => 'required|date_format:H:i|after:slots.*.from',
            'slots.*.capacity' => 'required|integer|between:1,10000',
            'is_active' => 'required|boolean',
            'version' => $id ? 'required|integer' : 'nullable',
        ]);
        $slots = $courier ? collect($data['slots'])->map(fn ($slot) => [
            'key' => $slot['from'].'-'.$slot['to'], 'from' => $slot['from'], 'to' => $slot['to'], 'capacity' => (int) $slot['capacity'],
        ])->sortBy('key')->values() : null;
        if ($slots && $slots->unique('key')->count() !== $slots->count()) {
            throw ValidationException::withMessages(['slots' => 'دو بازهٔ یکسان ثبت شده است.']);
        }
        $values = [
            'kind' => $data['kind'], 'name_fa' => $data['name_fa'], 'name_en' => $data['name_en'],
            'cities' => $data['cities'] === null ? null : json_encode(array_map('intval', $data['cities'])),
            'cost' => (int) $data['cost'], 'free_from' => $data['free_from'] === null ? null : (int) $data['free_from'],
            'days_min' => (int) $data['days_min'], 'days_max' => (int) ($courier ? $data['days_min'] : $data['days_max']),
            'weekdays' => $courier ? json_encode(array_map('intval', $data['weekdays'])) : null,
            'slots' => $slots?->toJson(), 'is_active' => (bool) $data['is_active'],
        ];

        $created = $id === null;
        $saved = DB::transaction(function () use ($request, $id, $data, $values) {
            $old = $id ? DB::table('shipping_methods')->where('id', $id)->lockForUpdate()->first() : null;
            if ($id) {
                abort_unless($old, 404);
                abort_if((int) $old->version !== (int) $data['version'], 409);
                DB::table('shipping_methods')->where('id', $id)->update($values + ['version' => $old->version + 1, 'updated_at' => now()]);
            } else {
                $id = DB::table('shipping_methods')->insertGetId($values + ['created_at' => now(), 'updated_at' => now()]);
            }
            $row = DB::table('shipping_methods')->find($id);
            LogService::audit($request->user(), 'settings', 'shipping.updated', [
                'from' => $old ? $this->present($old) : null, 'to' => $this->present($row),
            ], 'shipping_method', $id);

            return $row;
        });

        return response()->json($this->present($saved), $created ? 201 : 200);
    }

    private function present(object $row): array
    {
        return [
            'id' => (int) $row->id, 'kind' => $row->kind, 'name_fa' => $row->name_fa, 'name_en' => $row->name_en,
            'cities' => $row->cities === null ? null : json_decode($row->cities, true),
            'cost' => (int) $row->cost, 'free_from' => $row->free_from === null ? null : (int) $row->free_from,
            'days_min' => (int) $row->days_min, 'days_max' => (int) $row->days_max,
            'weekdays' => json_decode($row->weekdays ?? '[]', true), 'slots' => json_decode($row->slots ?? '[]', true),
            'is_active' => (bool) $row->is_active, 'version' => (int) $row->version,
        ];
    }
}
