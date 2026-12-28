<?php

namespace Modules\Catalog\Http\Controllers;

use App\Models\ContentTranslation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\Product;
use Modules\Log\Services\LogService;

/** Panel settings of a product page: its hand-picked rows and address, plus the waiting list. */
final class ProductPageAdminController
{
    private const LISTS = ['similar_ids' => 'product_related', 'companion_ids' => 'product_companions'];

    public function show(int $id)
    {
        $product = Product::findOrFail($id);
        $result = ['id' => $product->id];
        foreach (self::LISTS as $field => $table) {
            $result[$field] = DB::table($table)->where('product_id', $id)->orderBy('position')
                ->orderBy('related_product_id')->pluck('related_product_id');
        }
        $result['choices'] = Product::query()->whereKeyNot($id)->where('status', 'published')->orderBy('name')
            ->get(['id', 'name']);
        $result['slugs'] = (object) ContentTranslation::where('product_id', $id)->whereNotNull('slug')->pluck('slug', 'locale')->all();

        return response()->json($result);
    }

    public function save(Request $request, int $id)
    {
        $data = $request->validate([
            'similar_ids' => ['present', 'array', 'list', 'max:12'],
            'companion_ids' => ['present', 'array', 'list', 'max:12'],
            'similar_ids.*' => ['integer', 'distinct', Rule::notIn([$id]), Rule::exists('products', 'id')->whereNull('deleted_at')],
            'companion_ids.*' => ['integer', 'distinct', Rule::notIn([$id]), Rule::exists('products', 'id')->whereNull('deleted_at')],
            'slugs' => ['sometimes', 'array'],
            'slugs.*' => ['required', 'string', 'max:191', 'regex:/^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u'],
        ]);

        DB::transaction(function () use ($request, $data, $id) {
            $product = Product::lockForUpdate()->findOrFail($id);
            foreach (self::LISTS as $field => $table) {
                DB::table($table)->where('product_id', $id)->delete();
                DB::table($table)->insert(array_map(fn (int $related, int $position) => [
                    'product_id' => $id, 'related_product_id' => $related, 'position' => $position,
                ], array_map('intval', $data[$field]), array_keys($data[$field])));
            }
            foreach ($data['slugs'] ?? [] as $locale => $slug) {
                $row = ContentTranslation::where(['product_id' => $id, 'locale' => $locale])->lockForUpdate()->first();
                abort_unless($row, 422);
                if ($row->slug === $slug) continue;
                if (ContentTranslation::where('locale', $locale)->where('entity_type', 'product')->where('slug', $slug)
                    ->where('product_id', '!=', $id)->exists()) {
                    throw ValidationException::withMessages(["slugs.$locale" => 'این نشانی برای محصول دیگری ثبت شده است.']);
                }
                // Saving through the model writes the permanent redirect from the previous address.
                $row->slug = $slug;
                $row->save();
            }
            LogService::audit($request->user(), 'catalog', 'product.page', $data, 'product', $product->id);
        });

        return $this->show($id);
    }

    /** Demand per combination, most wanted first (F-413). */
    public function restock()
    {
        $rows = DB::table('catalog_restock_requests as r')->join('catalog_variants as v', 'v.id', 'r.variant_id')
            ->leftJoin('catalog_variants as source', 'source.id', 'v.source_variant_id')
            ->join('product_models as m', fn ($join) => $join->whereRaw('m.id = COALESCE(source.product_model_id, v.product_model_id)'))
            ->leftJoin('products as p', 'p.id', 'r.product_id')
            ->groupBy('r.variant_id', 'r.product_id', 'p.name', 'm.id', 'm.name', 'm.raw_status', 'v.color', 'v.size', 'v.model', 'v.sku')
            ->orderByDesc('waiting')->orderBy('r.variant_id')
            ->selectRaw('r.variant_id, r.product_id, p.name AS product_name, m.id AS model_id, m.name AS model_name, m.raw_status,
                v.color, v.size, v.model, v.sku, COUNT(*) AS waiting')
            ->get();

        return response()->json($rows->map(fn ($row) => [
            'variant_id' => (int) $row->variant_id, 'name' => $row->product_name ?? $row->model_name,
            'color' => $row->color, 'size' => $row->size, 'model' => $row->model, 'sku' => $row->sku,
            'raw_model_id' => $row->raw_status === null ? null : (int) $row->model_id,
            'product_id' => $row->product_id ? (int) $row->product_id : null, 'waiting' => (int) $row->waiting,
        ]));
    }
}
