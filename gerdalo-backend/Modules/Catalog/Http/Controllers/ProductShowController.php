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

    public function rows(\Illuminate\Http\Request $request, int $id, \Modules\Catalog\Services\ProductPage $page)
    {
        return response()->json($page->rows($id, \App\Services\ContentLocale::fromRequest($request)))->header('Cache-Control', 'no-store');
    }

    public function details(\Illuminate\Http\Request $request, int $id, \Modules\Catalog\Services\ProductPage $page)
    {
        return response()->json($page->details($id, \App\Services\ContentLocale::fromRequest($request)))->header('Cache-Control', 'no-store');
    }

    public function __invoke(\Illuminate\Http\Request $request, string $slug) {
        $locale = \App\Services\ContentLocale::fromRequest($request);
        $product = ProductOffer::query($locale, $request->boolean('deal'), variantId: max(0, $request->integer('variant')))->addSelect('products.ready_configuration')->where('pt.slug', $slug)->first();
        if ($product && !$product->variant_id && ($request->boolean('deal') || $request->integer('variant'))) {
            $product = ProductOffer::query($locale)->addSelect('products.ready_configuration')->where('pt.slug', $slug)->first();
        }
        abort_unless($product, 404);
        $relatedCategoryId = $product->related_category_id;
        $product->description = CatalogHtmlSanitizer::forDisplay($product->description);
        $locale->present(ProductOffer::present($product));
        $product->available_locales = $locale->availableLocales('product', $product->id);
        $images = DB::table('product_images as images')->where('images.product_id', $product->id)->orderByDesc('images.is_primary')->orderBy('images.position')->orderBy('images.id')->select('images.url','images.position','images.is_primary');
        $locale->join($images,'image','images.id','it');
        $images->addSelect('it.alt', 'images.color_key');
        $product->images = $images->get()->map(fn ($row) => $locale->present($row));
        if ($product->main_image_url && ! $product->images->contains(fn ($image) => $image->url === $product->main_image_url)) $product->images->prepend((object) ['url' => $product->main_image_url, 'position' => -1, 'is_primary' => true]);
        $product->variants = ProductOffer::variants($product->id, $locale);
        if ($product->ready_configuration !== null) {
            $product->customization = \Modules\Catalog\Services\StudioPublishing::gallery()
                ->join('product_models as raw', 'raw.id', 'swp.product_model_id')->where('products.id', $product->id)
                ->join('studio_works as work', 'work.id', 'swp.studio_work_id')
                ->first(['raw.slug as model', 'products.design_version_id as source', 'work.slug as design']);
            $product->color_choices = collect(\Modules\Catalog\Services\CatalogVariantOptions::choices('color'))
                ->whereIn('key', $product->variants->pluck('color_key')->filter()->unique()->all())->values()
                ->map(fn (array $color) => [
                    'key' => $color['key'], 'swatch' => $color['swatch'],
                    'label' => $color['labels'][$locale->locale] ?? $color['labels']['en'],
                ]);
            $product->seo = json_decode($product->ready_configuration, true)['seo'][$locale->locale] ?? null;
        }
        unset($product->ready_configuration);
        $manual = DB::table('product_related')->where('product_id', $product->id)->orderBy('position')->orderBy('related_product_id')->pluck('related_product_id');
        $related = ProductOffer::query($locale)->where('products.id', '!=', $product->id);
        if ($manual->isNotEmpty()) $related->whereIn('products.id', $manual);
        else $related->where('models.category_id', $relatedCategoryId);
        $items = $related->orderByDesc('products.published_at')->orderByDesc('products.id')->limit(8)->get();
        if ($manual->isNotEmpty()) $items = $items->sortBy(fn ($p) => $manual->search($p->id))->values();
        $product->related = ProductOffer::presentCards($items, $locale);
        $product->collections = PublicTaxonomy::links('collection', $locale, productId: $product->id);
        $product->tags = PublicTaxonomy::links('tag', $locale, productId: $product->id);
        return response()->json($product)->header('Cache-Control', 'no-store');
    }
}
