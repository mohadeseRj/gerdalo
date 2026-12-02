<?php
namespace Modules\Catalog\Http\Controllers;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\CatalogHtmlSanitizer;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\PublicTaxonomy;
class ProductShowController {
    public function localizedSlug(\Illuminate\Http\Request $request, int $id)
    {
        $locale = \App\Services\ContentLocale::fromRequest($request);
        $slug = ProductOffer::query($locale)->where('products.id', $id)->select('pt.slug')->value('pt.slug');
        abort_if($slug === null, 404);

        return response()->json(['slug' => $slug]);
    }

    public function __invoke(\Illuminate\Http\Request $request, string $slug) {
        $locale = \App\Services\ContentLocale::fromRequest($request);
        $product = ProductOffer::query($locale)->where('pt.slug', $slug)->first();
        abort_unless($product, 404);
        $relatedCategoryId = $product->related_category_id;
        $product->description = CatalogHtmlSanitizer::forDisplay($product->description);
        $locale->present(ProductOffer::present($product));
        $product->available_locales = $locale->availableLocales('product', $product->id);
        $images = DB::table('product_images as images')->where('images.product_id', $product->id)->orderByDesc('images.is_primary')->orderBy('images.position')->orderBy('images.id')->select('images.url','images.position','images.is_primary');
        $locale->join($images,'image','images.id','it');
        $images->addSelect('it.alt');
        $product->images = $images->get()->map(fn ($row) => $locale->present($row));
        if ($product->main_image_url && ! $product->images->contains(fn ($image) => $image->url === $product->main_image_url)) $product->images->prepend((object) ['url' => $product->main_image_url, 'position' => -1, 'is_primary' => true]);
        $product->variants = ProductOffer::variants($product->id, $locale);
        $manual = DB::table('product_related')->where('product_id', $product->id)->orderBy('position')->orderBy('related_product_id')->pluck('related_product_id');
        $related = ProductOffer::query($locale)->where('products.id', '!=', $product->id);
        if ($manual->isNotEmpty()) $related->whereIn('products.id', $manual);
        else $related->where('models.category_id', $relatedCategoryId);
        $items = $related->orderByDesc('products.published_at')->orderByDesc('products.id')->limit(8)->get();
        if ($manual->isNotEmpty()) $items = $items->sortBy(fn ($p) => $manual->search($p->id))->values();
        $product->related = $items->map(fn ($row) => $locale->present(ProductOffer::present($row)));
        $product->collections = PublicTaxonomy::links('collection', $locale, productId: $product->id);
        $product->tags = PublicTaxonomy::links('tag', $locale, productId: $product->id);
        return response()->json($product)->header('Cache-Control', 'no-store');
    }
}
