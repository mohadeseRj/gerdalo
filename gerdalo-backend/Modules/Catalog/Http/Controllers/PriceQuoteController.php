<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\Variant;
use Modules\Catalog\Services\ListingPrice;
use Modules\Catalog\Services\PriceEngine;
use Modules\Catalog\Services\PriceTables;
use Modules\Catalog\Services\ProductOffer;

final class PriceQuoteController
{
    public function __invoke(Request $request, PriceTables $tables, PriceEngine $engine)
    {
        $input = $request->validate([
            'items' => 'required|array|list|max:100',
            'items.*' => 'array:product_id,variant_id,quantity,areas,design_ids',
            'items.*.product_id' => 'nullable|integer|min:1',
            'items.*.variant_id' => 'required|integer|min:1',
            'items.*.quantity' => 'required|integer|between:1,1000000',
            'items.*.areas' => 'sometimes|array|list|max:20',
            'items.*.areas.*' => 'integer|min:0',
            'items.*.design_ids' => 'sometimes|array|list|max:20',
            'items.*.design_ids.*' => 'integer|min:1',
        ]);
        $items = collect($input['items']);
        $variants = Variant::with('productModel')->whereKey($items->pluck('variant_id')->all())
            ->where('is_active', true)->where('selection_enabled', true)->get()->keyBy('id');
        $sources = Variant::with('productModel')->whereKey($variants->pluck('source_variant_id')->filter()->all())
            ->where('is_active', true)->where('selection_enabled', true)->get()->keyBy('id');
        $products = ProductOffer::visibleProducts()->whereIn('id', $items->pluck('product_id')->filter())
            ->select('products.*')->get()->keyBy('id');
        $rates = $rows = $discounts = $stock = [];
        foreach ($items as $item) {
            $variant = $variants[$item['variant_id']] ?? null;
            abort_unless($variant, 422);
            $source = $variant->source_variant_id ? $sources->get($variant->source_variant_id) : $variant;
            $model = $source?->productModel;
            abort_unless($model?->price_ready, 409);
            if ($model->raw_status !== null) {
                abort_unless($model->raw_status === 'published' && DB::table('catalog_categories')
                    ->where('id', $model->category_id)->where('is_active', true)->exists(), 409);
            }
            $stock[$source->id] = ($stock[$source->id] ?? 0) + $item['quantity'];
            abort_if($stock[$source->id] > $source->stock - $source->reserved_stock, 409);
            $product = $products[$item['product_id'] ?? 0] ?? null;
            if (isset($item['product_id'])) {
                $activeDiscount = ProductOffer::visibleProducts()->where('products.id', $product?->id)
                        ->join('catalog_variants as v', 'v.product_model_id', 'products.product_model_id')
                        ->where('v.id', $variant->id)->whereRaw(ProductOffer::purchasableSql('v'))
                        ->selectRaw(ListingPrice::discountPercentSql('v').' AS active_discount')->first();
                abort_unless($activeDiscount, 422);
            } else {
                abort_unless(!$variant->source_variant_id && $model->raw_status === 'published', 422);
            }
            $rates[$model->id] ??= $tables->current($model);
            $row = $tables->row($model, $source, $rates[$model->id], $item['quantity'],
                $product?->design_version_id ? $product->design_factor : null, $product?->design_version_id);
            if ($product?->design_version_id) {
                $row['designs'][$product->design_version_id]['partners'] = \Modules\Catalog\Services\StudioPublishing::productShares($product->id);
            }
            if (isset($item['areas'])) {
                $row['print'] = [];
                foreach (array_unique($item['areas']) as $area) {
                    $detail = $model->raw_settings['area_details'][$area] ?? null;
                    abort_unless($detail !== null, 422);
                    $row['print'][$area] = $detail['fee_toman'] ?? 0;
                }
            }
            foreach (array_unique($item['design_ids'] ?? []) as $id) {
                if (isset($row['designs'][$id])) continue;
                $art = ProductOffer::visibleProducts()->where('design_version_id', $id)
                    ->whereExists(fn ($q) => $q->selectRaw('1')->from('designer_product_models')
                        ->whereColumn('product_id', 'products.id')->where('product_model_id', $model->id))->first();
                abort_unless($art, 422);
                $studio = DB::table('studio_work_products')->where('product_id', $art->id)->first();
                abort_if($studio && !$studio->customizable, 422);
                $row['designs'][$id] = ['factor' => $art->design_factor,
                    'partners' => \Modules\Catalog\Services\StudioPublishing::productShares($art->id)];
            }
            $rows[] = $row;
            $discounts[] = (int) ($activeDiscount->active_discount ?? 0);
            unset($activeDiscount);
        }
        $quote = $engine->quote($rows);
        $lines = [];
        foreach ($quote['lines'] as $i => $line) {
            $unit = ListingPrice::finalToman($line['unit'], 0, $discounts[$i]);
            $total = ListingPrice::finalToman($line['total'], 0, $discounts[$i]);
            $single = $rows[$i];
            $single['quantity'] = 1;
            $reference = $engine->quote([$single])['total'];
            $lines[] = [
                'variant_id' => $items[$i]['variant_id'], 'unit' => $unit, 'total' => $total,
                'display' => $line['display'], 'discount' => $line['unit'] - $unit,
                'discount_amount' => $line['total'] - $total, 'original_unit' => $line['unit'],
                'saving_percent' => $reference ? round(100 * ($reference - $line['unit']) / $reference, 1) : 0,
            ];
        }
        return response()->json(['lines' => $lines, 'total' => array_sum(array_column($lines, 'total'))])
            ->header('Cache-Control', 'no-store');
    }
}
