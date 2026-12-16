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
}
