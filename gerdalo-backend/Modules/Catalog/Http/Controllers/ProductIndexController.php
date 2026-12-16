<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\CatalogNameSearch;
use Illuminate\Http\Request;
use Modules\Catalog\Services\CatalogCategoryFacets;
use Modules\Catalog\Services\CatalogFilters;
use Modules\Catalog\Services\ProductOffer;

class ProductIndexController
{
    public function __invoke(Request $request, CatalogFilters $filters, CatalogCategoryFacets $categoryFacets)
    {
        $data = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1', 'max:1000000'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:24'],
            'q' => ['sometimes', 'string', 'max:200'],
            'category_id' => ['sometimes', 'integer', 'min:1'],
            'type' => ['sometimes', 'string', 'max:100'],
            'sort' => ['sometimes', 'in:price_asc,price_desc,newest,discount'],
            'purchasable' => ['sometimes', 'boolean'],
            'discounted' => ['sometimes', 'boolean'],
            'category_filters' => ['sometimes', 'boolean'],
        ] + ($request->boolean('category_filters') ? ['filters' => ['sometimes', 'array', 'max:100']] : CatalogFilters::INPUT));
        $locale = \App\Services\ContentLocale::fromRequest($request);
        $query = ProductOffer::query($locale);
        if (isset($data['q'])) {
            CatalogNameSearch::apply($query, $data['q'], 'pt.name', 'pt.title');
        }
        if (isset($data['type'])) $query->where('models.product_type', $data['type']);
        if ($request->boolean('purchasable')) {
            $query->whereExists(function ($variants) {
                $variants->selectRaw('1')->from('catalog_variants as v')
                    ->whereColumn('v.product_model_id', 'models.id')->whereRaw(ProductOffer::purchasableSql('v'));
            });
        }
        if ($request->boolean('discounted')) {
            $price = \Modules\Catalog\Services\ListingPrice::withDesignerShareSql('prices.base_price_toman');
            $query->where('products.discount_percent', '>', 0)
                ->whereRaw($price.' > '.\Modules\Catalog\Services\ListingPrice::finalSql($price));
        }
        $facets = null;
        $category = isset($data['category_id']) ? (int) $data['category_id'] : null;
        if ($request->boolean('category_filters')) {
            [$query, $facets] = $categoryFacets->listing($query, $locale, $category, $data['filters'] ?? []);
        } else {
            if ($category !== null) {
                $query->where('ct.category_id', $category);
            }
            $filters->apply($query, 'products', $locale, $data['filters'] ?? []);
        }
        $sort = $data['sort'] ?? 'newest';
        if (str_starts_with($sort, 'price_')) {
            $query->orderByRaw('prices.base_price_toman IS NULL')->orderBy('final_price', $sort === 'price_asc' ? 'asc' : 'desc');
        } elseif ($sort === 'discount') {
            $query->orderByDesc('products.discount_percent');
        }
        $page = $query->orderByDesc('products.published_at')->orderByDesc('products.id')
            ->paginate($data['per_page'] ?? 24)->withQueryString();
        $page->setCollection(ProductOffer::presentCards($page->getCollection(), $locale));
        return response()->json($facets === null ? $page : $page->toArray() + ['facets' => $facets]);
    }
}
