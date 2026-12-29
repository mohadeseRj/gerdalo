<?php

namespace Modules\Catalog\Http\Controllers;

use App\Support\InputText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\Variant;
use Modules\Catalog\Services\DesignPacks;
use Modules\Catalog\Services\OrderRows;
use Modules\Catalog\Services\PriceEngine;
use Modules\Log\Services\LogService;

/** Design packs in the panel and what a buyer may add to one combination (F-401, F-278). */
final class DesignPackController
{
    /** The packs of one combination, with the price of the goods without a print tariff. */
    public function offers(Request $request, OrderRows $orders, PriceEngine $engine): JsonResponse
    {
        $data = $request->validate([
            'variant_id' => 'required|integer|min:1', 'quantity' => 'sometimes|integer|between:1,1000000',
        ]);
        $locale = $request->query('locale') === 'en' ? 'en' : 'fa';
        $variant = Variant::with('productModel')->whereKey($data['variant_id'])->whereNull('source_variant_id')
            ->where('is_active', true)->where('selection_enabled', true)->first();
        $model = $variant?->productModel;
        $packs = $model && DesignPacks::offers($model) ? DesignPacks::forModel($model) : [];
        $result = ['packs' => [], 'rush' => null, 'single' => null, 'unit' => null, 'total' => null];
        if ($packs) {
            $row = ['pack' => true] + $orders->row($model, $variant, null, 1, []);
            $line = $engine->quote([['quantity' => (int) ($data['quantity'] ?? 1)] + $row])['lines'][0];
            $result = [
                'packs' => array_map(fn ($pack) => DesignPacks::present($pack, $locale), $packs),
                'rush' => DesignPacks::rush(),
                // "single" is sent back when adding; unit and total follow the chosen quantity.
                'single' => $engine->quote([$row])['total'], 'unit' => $line['unit'], 'total' => $line['total'],
            ];
        }

        return response()->json($result)->header('Cache-Control', 'no-store');
    }

    public function index(): JsonResponse
    {
        $settings = DB::table('design_pack_settings')->where('id', 1)->first();

        return response()->json([
            'packs' => DB::table('design_packs')->orderBy('position')->orderBy('id')->get()->map($this->present(...)),
            'rush_toman' => $settings->rush_toman === null ? null : (int) $settings->rush_toman,
            'rush_version' => (int) $settings->version,
            'categories' => DB::table('catalog_categories')->orderBy('name')->get(['id', 'name']),
            'models' => DB::table('product_models')->whereNotNull('raw_status')->where('studio_generated', false)
                ->orderBy('name')->get(['id', 'name']),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function save(Request $request, ?int $id = null): JsonResponse
    {
        $this->numbers($request, ['price_toman', 'position']);
        $data = $request->validate([
            'name_fa' => 'required|string|max:100',
            'name_en' => 'required|string|max:100',
            'description_fa' => 'nullable|string|max:1000',
            'description_en' => 'nullable|string|max:1000',
            'price_toman' => 'required|integer|min:1|max:9007199254740991',
            'categories' => 'present|array|list',
            'categories.*' => ['integer', 'distinct', Rule::exists('catalog_categories', 'id')],
            'models' => 'present|array|list',
            'models.*' => ['integer', 'distinct', Rule::exists('product_models', 'id')->whereNotNull('raw_status')],
            'position' => 'required|integer|min:0|max:100000',
            'is_active' => 'required|boolean',
            'version' => $id ? 'required|integer' : 'nullable',
        ]);
        if (!$data['categories'] && !$data['models']) {
            throw ValidationException::withMessages(['categories' => 'دست‌کم یک دسته یا محصول مجاز انتخاب کنید.']);
        }
        unset($data['version']);
        $values = [
            'categories' => json_encode(array_map('intval', $data['categories'])),
            'models' => json_encode(array_map('intval', $data['models'])),
        ] + $data;

        $saved = DB::transaction(function () use ($request, $id, $values) {
            if ($id) {
                $old = DB::table('design_packs')->where('id', $id)->lockForUpdate()->first();
                abort_unless($old, 404);
                abort_if((int) $old->version !== (int) $request->input('version'), 409);
                DB::table('design_packs')->where('id', $id)->update($values + ['version' => $old->version + 1, 'updated_at' => now()]);
            } else {
                $id = DB::table('design_packs')->insertGetId($values + ['created_at' => now(), 'updated_at' => now()]);
            }
            LogService::audit($request->user(), 'catalog', 'design_pack.saved',
                ['price' => $values['price_toman'], 'active' => (bool) $values['is_active']], 'design_pack', $id);

            return DB::table('design_packs')->find($id);
        });

        return response()->json($this->present($saved), $id ? 200 : 201);
    }

    /** The tariff of "I am in a hurry"; empty takes the option off the shop. */
    public function rush(Request $request): JsonResponse
    {
        $this->numbers($request, ['rush_toman']);
        $data = $request->validate([
            'rush_toman' => 'present|nullable|integer|min:1|max:9007199254740991', 'version' => 'required|integer',
        ]);
        DB::transaction(function () use ($request, $data) {
            $row = DB::table('design_pack_settings')->where('id', 1)->lockForUpdate()->first();
            abort_if((int) $row->version !== (int) $data['version'], 409);
            DB::table('design_pack_settings')->where('id', 1)
                ->update(['rush_toman' => $data['rush_toman'], 'version' => $row->version + 1]);
            LogService::audit($request->user(), 'catalog', 'design_pack.rush', ['rush' => $data['rush_toman']], 'design_pack', 0);
        });

        return response()->json(['rush_toman' => $data['rush_toman'] === null ? null : (int) $data['rush_toman']]);
    }

    /** Persian digits and separators are accepted, as in the other money fields. */
    private function numbers(Request $request, array $fields): void
    {
        foreach ($fields as $field) {
            $value = $request->input($field);
            if (is_string($value)) $request->merge([$field => InputText::number($value) === '' ? null : InputText::number($value)]);
        }
    }

    private function present(object $pack): array
    {
        return [
            'id' => (int) $pack->id, 'name_fa' => $pack->name_fa, 'name_en' => $pack->name_en,
            'description_fa' => $pack->description_fa, 'description_en' => $pack->description_en,
            'price_toman' => (int) $pack->price_toman, 'categories' => json_decode($pack->categories, true),
            'models' => json_decode($pack->models, true), 'position' => (int) $pack->position,
            'is_active' => (bool) $pack->is_active, 'version' => (int) $pack->version,
        ];
    }
}
