<?php

namespace Modules\Catalog\Services;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;

final class DesignerModelOptions
{
    public function eligible(string $type): Builder
    {
        $active = fn ($variants) => $variants->where('is_active', true);

        return ProductModel::query()->where('product_type', $type)->where('studio_generated', false)
            ->whereHas('variants', $active)->with(['variants' => $active])->orderBy('id');
    }

    public function category(string $type, ?int $selectedCategory): ?int
    {
        return $selectedCategory ?? ProductModel::query()->where('product_type', $type)
            ->where('studio_generated', false)->orderBy('id')->value('category_id');
    }

    public function sync(Product $product, Collection $models): void
    {
        $product->selectedModels()->sync($models->modelKeys());
        $sources = $models->flatMap(fn ($model) => $model->variants)->keyBy('id');
        $owned = Variant::query()->where('product_model_id', $product->product_model_id)->whereNotNull('source_variant_id');
        (clone $owned)->whereNotIn('source_variant_id', $sources->keys())->where('selection_enabled', true)->update(['selection_enabled' => false]);
        (clone $owned)->whereIn('source_variant_id', $sources->keys())->where('selection_enabled', false)->update(['selection_enabled' => true]);
        $missing = $sources->except($owned->pluck('source_variant_id')->all());
        if ($missing->isEmpty()) {
            return;
        }
        $created = now();
        Variant::query()->insert($missing->map(fn (Variant $source) => [
            'product_model_id' => $product->product_model_id, 'source_variant_id' => $source->id,
            'sku' => "DESIGN-{$product->id}-{$source->id}", 'price_toman' => $source->price_toman, 'stock' => 0,
            'color' => $source->color, 'size' => $source->size, 'model' => $source->model,
            'created_at' => $created, 'updated_at' => $created,
        ])->values()->all());
        $newIds = $owned->whereIn('source_variant_id', $missing->keys())->pluck('id', 'source_variant_id');
        $translations = DB::table('content_translations')->whereIn('variant_id', $missing->keys())
            ->get(['variant_id', 'locale', 'color', 'size', 'model', 'status', 'published_at'])->map(function ($translation) use ($newIds) {
                $row = (array) $translation;
                $row['entity_type'] = 'variant';
                $row['variant_id'] = $newIds[$row['variant_id']];

                return $row;
            });
        if ($translations->isNotEmpty()) {
            DB::table('content_translations')->insert($translations->all());
        }
    }
}
