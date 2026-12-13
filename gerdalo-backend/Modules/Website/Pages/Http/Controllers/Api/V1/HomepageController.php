<?php

namespace Modules\Website\Pages\Http\Controllers\Api\V1;

use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Services\ProductOffer;
use Modules\Website\Blog\Models\Blog;

class HomepageController
{
    private const CACHE_TTL = 60;
    private const DEFAULT_PRODUCT_COUNT = 8;

    public function show(Request $request): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $data = Cache::remember('homepage:v1:'.$locale->locale, self::CACHE_TTL, function () use ($locale) {
            $products = ProductOffer::query($locale)
                ->orderByDesc('products.published_at')->orderByDesc('products.id')
                ->limit($this->productCount())->get();

            return [
                'categories' => Category::publicQuery($locale)->orderBy('c.position')->orderBy('c.id')->get(['c.id', 'ct.name', 'ct.slug']),
                'products' => ProductOffer::presentCards($products, $locale)->map(fn ($product) => [
                    'id' => $product->id,
                    'slug' => $product->slug,
                    'name' => $product->name,
                    'main_image_url' => $product->main_image_url,
                    'category_name' => $product->category_name,
                    'original_price' => $product->original_price,
                    'final_price' => $product->final_price,
                    'has_discount' => $product->has_discount,
                    'discount_percent' => (int) $product->discount_percent,
                    'is_purchasable' => $product->is_purchasable,
                    'colors' => $product->colors,
                ]),
                'posts' => Blog::publishedIn($locale->locale)->with('photo')
                    ->orderByDesc('published_at')->orderByDesc('id')->limit(3)->get()
                    ->map(fn (Blog $post) => [
                        'id' => $post->id,
                        'slug' => $post->slug,
                        'title' => $post->title,
                        'published_at' => $post->published_at->toIso8601String(),
                        'photo' => $post->getPhotoForApi(),
                    ]),
            ];
        });

        return response()->json($data)->header('Cache-Control', 'no-store');
    }

    public function settings(): JsonResponse
    {
        return response()->json(['latest_product_count' => $this->productCount()]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate(['latest_product_count' => ['required', 'integer', 'min:1', 'max:48']]);
        $count = (int) $data['latest_product_count'];
        DB::table('homepage_settings')->upsert([['id' => 1, 'latest_product_count' => $count]], ['id'], ['latest_product_count']);

        return response()->json(['latest_product_count' => $count]);
    }

    private function productCount(): int
    {
        return (int) (DB::table('homepage_settings')->where('id', 1)->value('latest_product_count') ?? self::DEFAULT_PRODUCT_COUNT);
    }
}
