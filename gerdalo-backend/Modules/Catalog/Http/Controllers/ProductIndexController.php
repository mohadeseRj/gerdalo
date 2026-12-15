<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\CatalogNameSearch;
use Illuminate\Http\Request;
use Modules\Catalog\Services\CatalogFilters;

class ProductIndexController
{
    public function __invoke(Request $request, CatalogFilters $filters)
    {
        $data = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1', 'max:1000000'],
            'q' => ['sometimes', 'string', 'max:200'],
            'category_id' => ['sometimes', 'integer', 'min:1'],
            'type' => ['sometimes', 'string', 'max:100'],
            'sort' => ['sometimes', 'in:price_asc,price_desc,newest,discount'],
        ] + CatalogFilters::INPUT);
        $locale = \App\Services\ContentLocale::fromRequest($request);
        $query = \Modules\Catalog\Services\ProductOffer::query($locale);
        if (isset($data['q'])) {
            CatalogNameSearch::apply($query, $data['q'], 'pt.name', 'pt.title');
        }
        if (isset($data['category_id'])) $query->where('ct.category_id', $data['category_id']);
        if (isset($data['type'])) $query->where('models.product_type', $data['type']);
        $filters->apply($query, 'products', $locale, $data['filters'] ?? []);
        $sort = $data['sort'] ?? 'newest';
        if (str_starts_with($sort, 'price_')) {
            $query->orderByRaw('prices.base_price_toman IS NULL')->orderBy('final_price', $sort === 'price_asc' ? 'asc' : 'desc');
        } elseif ($sort === 'discount') {
            $query->orderByDesc('products.discount_percent');
        }
        $page = $query->orderByDesc('products.published_at')->orderByDesc('products.id')->paginate(24)->withQueryString();
        $page->setCollection(\Modules\Catalog\Services\ProductOffer::presentCards($page->getCollection(), $locale));
        return response()->json($page);
    }
}
