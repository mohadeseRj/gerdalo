<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProductIndexController
{
    public function __invoke(Request $request)
    {
        $data = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1', 'max:1000000'],
            'q' => ['sometimes', 'string', 'max:200'],
            'category_id' => ['sometimes', 'integer', 'min:1'],
            'type' => ['sometimes', 'string', 'max:100'],
            'sort' => ['sometimes', 'in:price_asc,price_desc,newest,discount'],
        ]);
        $locale = \App\Services\ContentLocale::fromRequest($request);
        $query = \Modules\Catalog\Services\ProductOffer::query($locale);
        $final = \Modules\Catalog\Services\ListingPrice::finalSql();
        if (isset($data['q'])) {
            $term = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], trim($data['q'])).'%';
            $query->where(fn ($q) => $q->whereRaw($locale->field('pt','name','products.name')." LIKE ? ESCAPE '!'", [$term])
                ->orWhereRaw($locale->field('pt','title','products.title')." LIKE ? ESCAPE '!'", [$term]));
        }
        if (isset($data['category_id'])) $query->where('models.category_id', $data['category_id']);
        if (isset($data['type'])) $query->where('models.product_type', $data['type']);
        $sort = $data['sort'] ?? 'newest';
        if (str_starts_with($sort, 'price_')) {
            $query->orderByRaw('prices.original_price IS NULL')->orderByRaw($final.($sort === 'price_asc' ? ' ASC' : ' DESC'));
        } elseif ($sort === 'discount') {
            $query->orderByDesc('products.discount_percent');
        }
        $page = $query->orderByDesc('products.published_at')->orderByDesc('products.id')->paginate(24)->withQueryString();
        $page->through(fn ($row) => $locale->present(\Modules\Catalog\Services\ProductOffer::present($row)));
        return response()->json($page);
    }
}
