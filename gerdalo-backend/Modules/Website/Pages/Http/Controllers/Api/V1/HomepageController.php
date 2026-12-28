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
    private const PRODUCT_COUNT = 6;

    public function show(Request $request): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $generation = Cache::get('homepage:generation', 'initial');
        $key = "homepage:v3:$generation:{$locale->locale}";
        $data = Cache::get($key);
        if ($data === null) {
            $now = now();
            $boundary = $now->copy()->addSeconds(self::CACHE_TTL);
            // A failed section is returned as null so the rest of the page keeps working.
            $section = fn (callable $load) => rescue($load, null);
            $data = [
                'categories' => $section(fn () => Category::publicQuery($locale)->orderBy('c.position')->orderBy('c.id')->get(['c.id', 'ct.name', 'ct.slug'])),
                'products' => $section(function () use ($locale, $now, &$boundary) {
                    $products = ProductOffer::query($locale)
                        ->addSelect('products.discount_starts_at', 'products.discount_ends_at')
                        ->selectSub(DB::table('catalog_discount_rules')->selectRaw('MIN(starts_at)')->where('starts_at', '>', $now), 'next_start')
                        ->selectSub(DB::table('catalog_discount_rules')->selectRaw('MIN(ends_at)')->where('ends_at', '>', $now), 'next_end')
                        ->orderByDesc('products.published_at')->orderByDesc('products.id')
                        ->limit(self::PRODUCT_COUNT)->get();
                    foreach ($products as $product) {
                        foreach (['discount_starts_at', 'discount_ends_at', 'next_start', 'next_end'] as $field) {
                            if (!$product->$field) continue;
                            $next = \Illuminate\Support\Carbon::parse($product->$field);
                            if ($next->gt($now) && $next->lt($boundary)) $boundary = $next;
                        }
                    }

                    return ProductOffer::presentCards($products, $locale)->map(fn ($product) => [
                        'id' => $product->id,
                        'variant_id' => $product->variant_id,
                        'color_key' => $product->color_key,
                        'discount_amount' => $product->discount_amount,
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
                    ]);
                }),
                'posts' => $section(fn () => Blog::publishedIn($locale->locale)->with('photo')
                    ->orderByDesc('published_at')->orderByDesc('id')->limit(3)->get()
                    ->map(fn (Blog $post) => [
                        'id' => $post->id,
                        'slug' => $post->slug,
                        'title' => $post->title,
                        'published_at' => $post->published_at->toIso8601String(),
                        'photo' => $post->getPhotoForApi(),
                    ])),
            ];
            if (!in_array(null, $data, true)) Cache::put($key, $data, $boundary);
        }

        return response()->json($data)->header('Cache-Control', 'no-store');
    }

}
