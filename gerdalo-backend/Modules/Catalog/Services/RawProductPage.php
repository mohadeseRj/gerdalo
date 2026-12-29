<?php

namespace Modules\Catalog\Services;

use App\Services\ContentLocale;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Http\Controllers\EditorToolsController;
use Modules\Catalog\Http\Controllers\RawCatalogController;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Media\Models\Media;

/** Public data of the raw product page beyond the item itself (F-154 to F-170). */
final class RawProductPage
{
    private const ROW_LIMIT = 12;

    public function __construct(
        private readonly ProductPage $pages,
        private readonly RawCatalogMedia $media,
        private readonly StorefrontListing $listing,
        private readonly PriceTables $prices,
    ) {}

    public function present(array $item, ProductModel $model, ContentLocale $locale): array
    {
        $settings = $model->raw_settings;
        $category = Category::findOrFail($model->category_id);
        $defaults = $category->model_defaults ?? [];
        $colorKeys = $model->variants()->pluck('color', 'id');
        foreach ($item['variants'] as &$variant) {
            $variant['color_key'] ??= ProductPage::colorKey($colorKeys[$variant['id']] ?? null);
        }
        unset($variant);

        $areas = DB::table('catalog_model_print_areas')->where('product_model_id', $model->id)->orderBy('position')
            ->get(['name', 'width_mm', 'height_mm', 'pixel_width', 'pixel_height', 'safe_margin_mm'])
            ->map(fn ($area, $i) => (array) $area + ($settings['area_details'][$i] ?? []) + ['side' => 'front'])
            ->map(function (array $area) {
                unset($area['fee_toman']);

                return $area;
            });
        $sizeImage = !empty($defaults['size_image_id']) ? Media::query()->public()->find($defaults['size_image_id'])?->url : null;

        return [
            ...$item,
            'id' => $model->id,
            'available_locales' => DB::table('catalog_raw_model_translations')->where('product_model_id', $model->id)
                ->whereNotNull('name')->whereNotNull('description')->pluck('locale'),
            'category_path' => $this->pages->categoryPath($model->category_id, $locale),
            'gallery' => $this->gallery($model, $settings),
            'areas' => $areas,
            'specifications' => $this->pages->specifications($category, $settings, $settings['attributes'] ?? [], $locale),
            'size_guide' => filled($defaults['sizes'] ?? null) || $sizeImage
                ? ['text' => $defaults['sizes'] ?? '', 'image' => $sizeImage] : null,
            'preparation_days' => isset($defaults['days']) ? (int) $defaults['days'] : null,
            'print_description' => DB::table('catalog_raw_model_translations')->where('product_model_id', $model->id)
                ->where('locale', $locale->locale)->value('print_description'),
            'upload' => array_intersect_key(EditorToolsController::settings(), array_flip(['formats', 'maxKb', 'minimum', 'warning'])),
            'designs' => $this->designs($model, $locale),
            'samples' => $this->samples($model, $locale),
            'similar' => $this->similar($model, $settings, $locale),
        ];
    }

    /** Real photos of every color; print samples come last and are marked. */
    private function gallery(ProductModel $model, array $settings): array
    {
        $photos = RawCatalogController::photoRows([$model->id])
            ->map(fn ($row) => ['color' => $row->color_key, 'side' => 'front', 'url' => $row->url]);
        $extra = collect($settings['extra_photos'] ?? []);
        $files = $this->media->eligible('photo')->whereKey($extra->pluck('media_id')->all())->get()->keyBy('id');
        $order = ['back' => 1, 'detail' => 2, 'sample' => 3, 'sample2' => 4];

        return $photos->concat($extra->filter(fn ($photo) => isset($files[$photo['media_id']]))
            ->sortBy(fn ($photo) => $order[$photo['side']] ?? 9)
            ->map(fn ($photo) => [
                'color' => $photo['color_key'], 'url' => $files[$photo['media_id']]->url,
                'side' => str_starts_with($photo['side'], 'sample') ? 'sample' : $photo['side'],
            ]))->values()->all();
    }

    /** Designs allowed on this model, best sellers of 90 days first, then newest; three per designer. */
    private function designs(ProductModel $model, ContentLocale $locale): array
    {
        $sold = SalesRanking::units('design');

        return DesignPages::perDesigner($this->listing->cards($locale, 'design', $this->prices, $model->slug)
            ->sortBy([fn ($a, $b) => ($sold[$b->id] ?? 0) <=> ($sold[$a->id] ?? 0), ['published', 'desc'], ['id', 'desc']])->values())
            ->take(self::ROW_LIMIT)->map(function ($card) {
                $card->kind = 'design';

                return $card;
            })->values()->all();
    }

    /** Ready products of this model, best sellers first. */
    private function samples(ProductModel $model, ContentLocale $locale): array
    {
        $derived = DB::table('catalog_variants as v')->join('catalog_variants as source', 'source.id', 'v.source_variant_id')
            ->where('source.product_model_id', $model->id)->select('v.product_model_id');
        $rows = ProductOffer::query($locale)
            ->where(fn ($q) => $q->where('products.product_model_id', $model->id)->orWhereIn('products.product_model_id', $derived))
            ->orderByDesc('products.published_at')->orderByDesc('products.id')->limit(200)->get()
            ->filter(fn ($row) => $row->is_purchasable);
        $sold = SalesRanking::units('ready');
        // A stable sort keeps the newest first among equal sales.
        $rows = $rows->sortByDesc(fn ($row) => $sold[$row->id] ?? 0)->take(self::ROW_LIMIT)->values();

        return ProductOffer::presentCards($rows, $locale)->map(function ($card) {
            $card->is_purchasable = (bool) $card->is_purchasable;
            unset($card->description);

            return $card;
        })->all();
    }

    /** Other raw models of the category; the admin's picks come first. */
    private function similar(ProductModel $model, array $settings, ContentLocale $locale): array
    {
        $chosen = array_flip(array_map('intval', $settings['similar_ids'] ?? []));
        $sameCategory = ProductModel::publishedRaw()->where('studio_generated', false)->where('category_id', $model->category_id)
            ->orderByDesc('id')->pluck('id');
        $cards = $this->listing->cards($locale, 'raw', $this->prices)->forget($model->id);
        $ids = collect(array_keys($chosen))->concat($sameCategory)->unique()->filter(fn ($id) => $cards->has($id));

        return $ids->take(self::ROW_LIMIT)->map(function ($id) use ($cards) {
            $card = $cards[$id];
            $card->kind = 'raw';

            return $card;
        })->values()->all();
    }
}
