<?php

namespace Modules\Catalog\Services;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

final class CatalogFilterOptionCounts
{
    public function forCategory(Builder $products, int $categoryId, int $filterId): array
    {
        $eligible = (clone $products)->select('products.id')->where('ct.category_id', $categoryId)->reorder();

        return DB::table('catalog_product_filter_options as value')
            ->joinSub($eligible, 'eligible', 'eligible.id', '=', 'value.product_id')
            ->join('catalog_filter_options as option', 'option.id', '=', 'value.option_id')
            ->join('catalog_category_filters as attachment', function ($join) use ($categoryId) {
                $join->on('attachment.filter_id', '=', 'value.filter_id')->where('attachment.category_id', $categoryId);
            })
            ->join('catalog_filters as filter', 'filter.id', '=', 'value.filter_id')
            ->where('value.filter_id', $filterId)->where('filter.scope', 'product')
            ->whereNull('filter.archived_at')->whereNull('option.archived_at')
            ->selectRaw('option.key, COUNT(DISTINCT value.product_id) AS product_count')
            ->groupBy('option.key')->pluck('product_count', 'key')->map(fn ($count) => (int) $count)->all();
    }

    public function boolean(Builder $products, int $filterId): array
    {
        return $this->scalars($products, $filterId)->whereNotNull('attribute_value.bool_value')
            ->selectRaw('attribute_value.bool_value, COUNT(DISTINCT eligible.id) AS product_count')
            ->groupBy('attribute_value.bool_value')->pluck('product_count', 'bool_value')
            ->map(fn ($count) => (int) $count)->all();
    }

    public function range(Builder $products, int $filterId): ?array
    {
        $bounds = $this->scalars($products, $filterId)->whereNotNull('attribute_value.number_value')
            ->selectRaw('MIN(attribute_value.number_value) AS minimum, MAX(attribute_value.number_value) AS maximum')->first();

        return $bounds->minimum === null ? null : [
            'min' => CatalogFilterNumber::format($bounds->minimum),
            'max' => CatalogFilterNumber::format($bounds->maximum),
        ];
    }

    private function scalars(Builder $products, int $filterId): Builder
    {
        $eligible = (clone $products)->select('products.id')->reorder();

        return DB::table('catalog_product_filter_values as attribute_value')
            ->joinSub($eligible, 'eligible', 'eligible.id', '=', 'attribute_value.product_id')
            ->where('attribute_value.filter_id', $filterId);
    }
}
