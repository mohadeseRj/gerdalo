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
        $prices = DB::table('catalog_variants')->select('product_model_id')
            ->selectRaw('MIN(price_toman) AS original_price')->where('is_active', true)->groupBy('product_model_id');
        $final = \Modules\Catalog\Services\ListingPrice::finalSql();
        $query = DB::table('products')
            ->leftJoin('product_models as models', 'models.id', '=', 'products.product_model_id')
            ->leftJoin('catalog_categories as categories', 'categories.id', '=', 'models.category_id')
            ->leftJoinSub($prices, 'prices', 'prices.product_model_id', '=', 'models.id')
            ->select(['products.id', 'products.name', 'products.title', 'products.slug', 'products.main_image_url',
                'products.discount_percent', 'categories.id as category_id', 'categories.name as category_name',
                'models.product_type', 'prices.original_price'])
            ->selectRaw("$final AS final_price")
            ->whereNotNull('products.published_at')->where('products.published_at', '<=', now())
            ->whereBetween('products.discount_percent', [0, 100]);
        if (isset($data['q'])) {
            $term = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], trim($data['q'])).'%';
            $query->where(fn ($q) => $q->whereRaw("products.name LIKE ? ESCAPE '!'", [$term])
                ->orWhereRaw("products.title LIKE ? ESCAPE '!'", [$term]));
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
        $page->through(function ($row) {
            $row->currency = 'TOMAN';
            foreach (['original_price', 'final_price'] as $key) $row->$key = $row->$key === null ? null : (int) $row->$key;
            $row->price = $row->final_price;
            $row->discount_amount = $row->original_price === null ? null : $row->original_price - $row->final_price;
            $row->has_discount = $row->discount_amount !== null && $row->discount_amount > 0;
            return $row;
        });
        return response()->json($page);
    }
}
