<?php
namespace Modules\Catalog\Http\Controllers;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\ProductOffer;
class ProductShowController {
    public function __invoke(string $slug) {
        $product = ProductOffer::query()->where('products.slug', $slug)->first();
        abort_unless($product, 404);
        ProductOffer::present($product);
        $product->images = DB::table('product_images')->where('product_id', $product->id)->orderBy('position')->orderBy('id')->get(['url','alt','position']);
        if ($product->main_image_url) $product->images->prepend((object) ['url' => $product->main_image_url, 'alt' => $product->title ?: $product->name, 'position' => -1]);
        $product->variants = ProductOffer::variants($product->id);
        $manual = DB::table('product_related')->where('product_id', $product->id)->orderBy('position')->orderBy('related_product_id')->pluck('related_product_id');
        $related = ProductOffer::query()->where('products.id', '!=', $product->id);
        if ($manual->isNotEmpty()) $related->whereIn('products.id', $manual);
        else $related->where('models.category_id', $product->category_id);
        $items = $related->orderByDesc('products.published_at')->orderByDesc('products.id')->limit(8)->get();
        if ($manual->isNotEmpty()) $items = $items->sortBy(fn ($p) => $manual->search($p->id))->values();
        $product->related = $items->map([ProductOffer::class, 'present']);
        return response()->json($product);
    }
}
