<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\Variant;
use Modules\Catalog\Services\ListingPrice;
use Modules\Catalog\Services\PriceEngine;
use Modules\Catalog\Services\OrderRows;
use Modules\Catalog\Services\ProductOffer;

final class PriceQuoteController
{
    public function __invoke(Request $request, OrderRows $orders, PriceEngine $engine)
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
        $rows = $discounts = $stock = [];
        // Pieces the buyer already holds for their own order still count for them.
        $user = $request->user('api');
        $held = $user ? DB::table('cart_lines')->where('user_id', $user->id)->whereNull('removed_at')->where('held', '>', 0)
            ->groupBy('held_variant_id')->selectRaw('held_variant_id, SUM(held) AS total')->pluck('total', 'held_variant_id') : collect();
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
            abort_if($stock[$source->id] > $source->stock - $source->reserved_stock + (int) ($held[$source->id] ?? 0), 409);
            $product = $products[$item['product_id'] ?? 0] ?? null;
            $discount = 0;
            if (isset($item['product_id'])) {
                $discount = $product ? OrderRows::discount($product->id, $variant->id) : null;
                abort_unless($discount !== null, 422);
            } else {
                abort_unless(!$variant->source_variant_id && $model->raw_status === 'published', 422);
            }
            $row = $orders->row($model, $source, $product, $item['quantity'], $item['areas'] ?? null, $item['design_ids'] ?? []);
            abort_unless($row, 422);
            $rows[] = $row;
            $discounts[] = $discount;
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
