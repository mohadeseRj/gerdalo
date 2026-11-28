<?php
namespace Modules\Catalog\Http\Controllers;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\ProductOffer;
class ProductShowController {
    public function __invoke(\Illuminate\Http\Request $request, string $slug) {
        $locale = \App\Services\ContentLocale::fromRequest($request);
        $product = ProductOffer::query($locale)->where(function ($q) use ($slug) {
            $q->where('ptr.slug',$slug)->orWhereRaw('COALESCE(ptd.slug, products.slug) = ?',[$slug]);
        })->orderByRaw('CASE WHEN ptr.slug = ? THEN 0 ELSE 1 END',[$slug])->first();
        abort_unless($product, 404);
        $locale->present(ProductOffer::present($product));
        $images = DB::table('product_images as images')->where('images.product_id', $product->id)->orderByDesc('images.is_primary')->orderBy('images.position')->orderBy('images.id')->select('images.url','images.alt','images.position','images.is_primary');
        $locale->join($images,'image','images.id','it');
        $locale->select($images,'it',['alt'=>['images.alt','alt']]);
        $product->images = $images->get()->map(fn ($row) => $locale->present($row));
        if ($product->main_image_url && ! $product->images->contains(fn ($image) => $image->url === $product->main_image_url)) $product->images->prepend((object) ['url' => $product->main_image_url, 'alt' => $product->title ?: $product->name, 'position' => -1, 'is_primary' => true]);
        $product->variants = ProductOffer::variants($product->id, $locale);
        $manual = DB::table('product_related')->where('product_id', $product->id)->orderBy('position')->orderBy('related_product_id')->pluck('related_product_id');
        $related = ProductOffer::query($locale)->where('products.id', '!=', $product->id);
        if ($manual->isNotEmpty()) $related->whereIn('products.id', $manual);
        else $related->where('models.category_id', $product->category_id);
        $items = $related->orderByDesc('products.published_at')->orderByDesc('products.id')->limit(8)->get();
        if ($manual->isNotEmpty()) $items = $items->sortBy(fn ($p) => $manual->search($p->id))->values();
        $product->related = $items->map(fn ($row) => $locale->present(ProductOffer::present($row)));
        return response()->json($product);
    }
}
