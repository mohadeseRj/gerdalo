<?php

namespace Modules\Catalog\Http\Controllers;

use Modules\Catalog\Services\ProductSearch;
use Modules\Users\Services\PublicDesignerProfile;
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
            'q' => ['sometimes', 'string', 'max:100'],
            'category_id' => ['sometimes', 'integer', 'min:1'],
            'type' => ['sometimes', 'string', 'max:100'],
            'sort' => ['sometimes', 'in:price_asc,price_desc,newest,discount,bestseller,rating'],
            'purchasable' => ['sometimes', 'boolean'],
            'discounted' => ['sometimes', 'boolean'],
            'category_filters' => ['sometimes', 'boolean'],
        ] + ($request->boolean('category_filters') ? ['filters' => ['sometimes', 'array', 'max:100']] : CatalogFilters::INPUT));
        $locale = \App\Services\ContentLocale::fromRequest($request);
        $deals = $request->boolean('discounted');
        $query = ProductOffer::query($locale, $deals, search: isset($data['q']));
        if (isset($data['q'])) {
            PublicDesignerProfile::translate($query, $locale, 'products.designer_id', 'artist');
            ProductSearch::apply($query, $locale, $data['q']);
            if (!isset($data['sort'])) $query->orderByDesc('relevance');
        }
        if (isset($data['type'])) $query->where('models.product_type', $data['type']);
        if ($request->boolean('purchasable')) {
            $query->whereExists(function ($variants) {
                $variants->selectRaw('1')->from('catalog_variants as v')
                    ->whereColumn('v.product_model_id', 'models.id')->whereRaw(ProductOffer::purchasableSql('v'));
            });
        }
        if ($request->boolean('discounted')) {
            $query->whereNotNull('displayed.id');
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
            $query->orderByRaw('displayed.price_toman IS NULL')->orderBy('final_price', $sort === 'price_asc' ? 'asc' : 'desc');
        } elseif ($sort === 'discount') {
            $query->orderByDesc('discount_percent');
        } elseif ($sort === 'bestseller') {
            $query->orderByRaw("COALESCE((SELECT s.units FROM catalog_sales s WHERE s.type = 'ready' AND s.item_id = products.id), 0) DESC");
        } elseif ($sort === 'rating') {
            // Unrated products count as zero and follow the rated ones.
            $query->orderByRaw("COALESCE((SELECT AVG(r.published_rating) FROM catalog_reviews r
                WHERE r.subject_type = 'ready' AND r.subject_id = products.id), 0) DESC");
        }
        $page = $query->orderByDesc('products.published_at')->orderByDesc('products.id')
            ->paginate($data['per_page'] ?? 24)->withQueryString();
        $page->setCollection(ProductOffer::presentCards($page->getCollection(), $locale));
        if ($deals) {
            $page->getCollection()->each(fn ($product) => $product->deal = $product->has_discount);
        }
        return response()->json($facets === null ? $page : $page->toArray() + ['facets' => $facets]);
    }
}
