<?php

namespace Modules\Catalog\Services;

use App\Services\ContentLocale;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Http\Controllers\RawCatalogController;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\StudioWork;
use Modules\Users\Models\User;
use Modules\Users\Services\PublicDesignerProfile;

/** Public data of a gallery design: its page and its place in the editor (F-176 to F-192, F-205). */
final class DesignPages
{
    private const ROW_LIMIT = 12;

    public function __construct(
        private readonly StorefrontListing $listing,
        private readonly PriceTables $prices,
        private readonly PriceEngine $engine,
        private readonly ProductPage $pages,
    ) {}

    public static function allowed(int $version, int $model): bool
    {
        return StudioPublishing::gallery()->where('products.design_version_id', $version)
            ->where('swp.product_model_id', $model)->exists();
    }

    public static function perDesigner(Collection $cards, int $limit = 3): Collection
    {
        $count = [];

        return $cards->filter(function ($card) use (&$count, $limit) {
            return ($count[$card->designer_id] = ($count[$card->designer_id] ?? 0) + 1) <= $limit;
        })->values();
    }

    /**
     * @param array<string, int|null> $chosen raw model slug to the color and size the buyer already picked
     */
    public function page(string $slug, ContentLocale $locale, array $chosen = [], ?string $from = null, ?string $category = null): array
    {
        $work = StudioWork::where('slug', $slug)->firstOrFail();
        $visible = ProductOffer::visibleProducts()->join('studio_work_products as swp', 'swp.product_id', 'products.id')
            ->where('swp.studio_work_id', $work->id)->where('swp.stopped', false)
            ->orderBy('swp.product_model_id')
            ->get(['swp.product_model_id', 'swp.product_id', 'swp.customizable', 'swp.snapshot',
                'products.design_version_id', 'products.design_factor', 'products.main_image_url']);
        // Unpublished work or a stopped designer leaves nothing public.
        abort_if($visible->isEmpty(), 404);

        $links = $visible->where('customizable', 1)->values();
        $snapshot = json_decode(($links->first() ?? $visible->first())->snapshot, true);
        $title = ($locale->locale === 'en' ? ($snapshot['english'] ?? null) : null) ?: ($snapshot['name'] ?? $work->name);
        $ready = $this->ready($visible->pluck('product_id')->all(), $locale);
        $base = ['id' => $work->id, 'slug' => $work->slug, 'name' => $title, 'ready' => $ready];
        if ($links->isEmpty()) return $base + ['available' => false];

        $models = $this->models($links, $locale, $chosen);
        $priority = $category;
        $models = $models->sortBy([
            fn ($a, $b) => $b['available'] <=> $a['available'],
            fn ($a, $b) => ($b['category']['slug'] ?? '') === $priority ? 1 : (($a['category']['slug'] ?? '') === $priority ? -1 : 0),
        ])->values();
        $sellable = $models->where('available', true);
        $source = $from ? $models->firstWhere('slug', $from) : null;
        $topics = $this->topics($snapshot, $locale);
        $designer = $this->designer($work->designer_id, $locale);

        return $base + [
            'available' => true,
            'description' => $snapshot['description'] ?? null,
            'tags' => array_values($snapshot['tags'] ?? []),
            // The designer's collections that hold a product of this work (F-191).
            'collections' => PublicTaxonomy::links('collection', $locale, $visible->pluck('product_id')->all(), $work->designer_id),
            'topics' => $topics,
            'designer' => $designer,
            'image' => '/api/v1/studio-gallery/'.$links->first()->design_version_id,
            'models' => $models->all(),
            'start_price' => $sellable->min('design_price'),
            'removed' => array_values(array_diff(array_keys($chosen), $sellable->pluck('slug')->all())),
            'supports_designer' => $sellable->max('design_price') > 0,
            ...$this->rows($work, $snapshot, $locale, $source['slug'] ?? null),
        ];
    }

    /** Gallery designs of one raw model, each with the designer's suggested layout. */
    public function forModel(ProductModel $model, ContentLocale $locale): array
    {
        $area = DB::table('catalog_model_print_areas')->where('product_model_id', $model->id)->orderBy('position')->first();
        $rows = StudioPublishing::gallery()->where('swp.product_model_id', $model->id)
            ->join('studio_works as work', 'work.id', 'swp.studio_work_id')->whereNull('work.deleted_at')
            ->orderByDesc('products.published_at')->orderByDesc('products.id')
            ->get(['work.id as work', 'work.slug', 'work.name', 'work.designer_id', 'swp.snapshot',
                'products.design_version_id', 'products.design_factor']);
        $files = DesignVersion::whereKey($rows->pluck('design_version_id')->all())->get()->keyBy('id');
        $variant = $model->variants()->where('is_active', true)->where('selection_enabled', true)->orderBy('id')->first();

        return $rows->map(function ($row) use ($model, $area, $files, $variant, $locale) {
            $snapshot = json_decode($row->snapshot, true);
            $file = $files[$row->design_version_id];

            return [
                'id' => (int) $row->design_version_id, 'work' => (int) $row->work, 'slug' => $row->slug,
                'name' => ($locale->locale === 'en' ? ($snapshot['english'] ?? null) : null) ?: ($snapshot['name'] ?? $row->name),
                'image' => '/api/v1/studio-gallery/'.$row->design_version_id,
                'width' => $file->width, 'height' => $file->height,
                'topics' => $this->topics($snapshot, $locale),
                'price' => $variant && $model->price_ready
                    ? $this->price($model, $variant, (int) $row->design_factor, (int) $row->design_version_id)['display']['design'] : null,
                'layout' => self::layout($area, $file, $snapshot['models'][$model->id] ?? []),
            ];
        })->values()->all();
    }

    /** The studio placement, as a share of the first print area. */
    public static function layout(?object $area, DesignVersion $file, array $choice): array
    {
        $areaWidth = (float) ($area->width_mm ?? 0);
        $areaHeight = (float) ($area->height_mm ?? 0);
        $margin = (float) ($area->safe_margin_mm ?? 0);
        $width = $areaWidth - 2 * $margin;
        $height = $areaHeight - 2 * $margin;
        if ($width <= 0 || $height <= 0) {
            return ['x' => .5, 'y' => .5, 'width' => min(1, $file->width / $file->height), 'height' => min(1, $file->height / $file->width)];
        }
        $mm = min($width / $file->width, $height / $file->height) * ($choice['scale'] ?? 100) / 100;
        $w = $file->width * $mm / $areaWidth;
        $h = $file->height * $mm / $areaHeight;

        return [
            'x' => $margin / $areaWidth + ($width / $areaWidth - $w) * ($choice['x'] ?? 50) / 100 + $w / 2,
            'y' => $margin / $areaHeight + ($height / $areaHeight - $h) * ($choice['y'] ?? 50) / 100 + $h / 2,
            'width' => $w, 'height' => $h,
        ];
    }

    private function price(ProductModel $model, object $variant, int $factor, int $version): array
    {
        $row = $this->prices->row($model, $variant, $this->prices->current($model), 1, $factor, $version);

        return $this->engine->quote([$row])['lines'][0];
    }

    private function models(Collection $links, ContentLocale $locale, array $chosen): Collection
    {
        $models = ProductModel::publishedRaw()->whereKey($links->pluck('product_model_id')->all())
            ->join('catalog_raw_model_translations as text', 'text.product_model_id', 'product_models.id')
            ->where('text.locale', $locale->locale)->whereNotNull('text.name')->whereNotNull('text.description')
            ->with(['variants' => fn ($q) => $q->where('is_active', true)->where('selection_enabled', true)->orderBy('id')])
            ->get(['product_models.*', 'text.name as localized'])->keyBy('id');
        $photos = RawCatalogController::photoRows($models->modelKeys())->groupBy('product_model_id');
        $previews = DB::table('product_images')->whereIn('product_id', $links->pluck('product_id'))
            ->where('ready_preview', true)->get(['product_id', 'color_key', 'url'])->groupBy('product_id');
        $colors = array_column(CatalogVariantOptions::choices('color'), null, 'key');

        return $links->filter(fn ($link) => $models->has($link->product_model_id))->map(function ($link) use ($models, $photos, $previews, $colors, $locale, $chosen) {
            $model = $models[$link->product_model_id];
            $snapshot = json_decode($link->snapshot, true);
            $choice = $snapshot['models'][$model->id] ?? [];
            $coordinates = $model->raw_settings ? app(RawCatalogInventory::class)->coordinates($model->raw_settings) : [];
            $color = fn ($variant) => $coordinates[$variant->raw_combination_key]['color_key'] ?? $variant->color_key
                ?? ProductPage::colorKey($variant->color);
            $stock = $model->variants->filter(fn ($variant) => $variant->stock > $variant->reserved_stock);
            $picked = $stock->firstWhere('id', $chosen[$model->slug] ?? 0);
            $variant = $picked ?? $stock->first(fn ($item) => $color($item) === ($choice['cover'] ?? null))
                ?? $stock->first() ?? $model->variants->first();
            $available = $model->price_ready && $stock->isNotEmpty();
            $quote = $variant && $model->price_ready
                ? $this->price($model, $variant, (int) $link->design_factor, (int) $link->design_version_id) : null;
            $images = $previews->get($link->product_id, collect());
            $photo = RawCatalogController::defaultPhoto($photos->get($model->id, collect()));
            $category = $this->pages->categoryPath($model->category_id, $locale)[0] ?? null;

            return [
                'slug' => $model->slug, 'name' => $model->localized, 'category' => $category,
                'photo' => $photo?->url,
                'preview' => $variant ? ($images->firstWhere('color_key', $color($variant))?->url ?? $link->main_image_url) : $link->main_image_url,
                'variant_id' => $variant?->id, 'picked' => (bool) $picked, 'available' => $available,
                'version' => (int) $link->design_version_id,
                'price' => $quote['unit'] ?? null, 'design_price' => $quote['display']['design'] ?? null,
                'colors' => $model->variants->map($color)->filter()->unique()->values()->map(fn ($key) => [
                    'label' => $colors[$key]['labels'][$locale->locale] ?? $key, 'swatch' => $colors[$key]['swatch'] ?? $key,
                ]),
                'sizes' => $model->variants->pluck('size')->filter()->unique()->values(),
                'specifications' => $this->pages->specifications(\Modules\Catalog\Models\Category::find($model->category_id),
                    $model->raw_settings, $model->raw_settings['attributes'] ?? [], $locale),
            ];
        })->values();
    }

    private function ready(array $ids, ContentLocale $locale): array
    {
        $rows = ProductOffer::query($locale)->whereIn('products.id', $ids)
            ->orderByDesc('products.published_at')->orderByDesc('products.id')->get()->take(self::ROW_LIMIT)->values();

        return ProductOffer::presentCards($rows, $locale)->map(function ($card) {
            $card->is_purchasable = (bool) $card->is_purchasable;
            unset($card->description);

            return $card;
        })->all();
    }

    /** Other designs of the designer, then similar designs of others (F-191). */
    private function rows(StudioWork $work, array $snapshot, ContentLocale $locale, ?string $model): array
    {
        $cards = $this->listing->cards($locale, 'design', $this->prices, $model)->forget($work->id)->map(function ($card) {
            $card->kind = 'design';

            return $card;
        });
        $own = $cards->where('designer_id', $work->designer_id)->sortByDesc('published')->take(self::ROW_LIMIT)->values();
        $others = $cards->where('designer_id', '!=', $work->designer_id);
        $snapshots = DB::table('studio_work_products')->whereIn('studio_work_id', $others->keys())
            ->pluck('snapshot', 'studio_work_id')->map(fn ($json) => json_decode($json, true));
        $rank = function ($card) use ($snapshots, $snapshot) {
            $theirs = $snapshots[$card->id] ?? [];
            $topic = ($theirs['topic'] ?? null) === ($snapshot['topic'] ?? null);
            $style = ($theirs['style'] ?? null) === ($snapshot['style'] ?? null);

            return $topic && $style ? 3 : ($topic ? 2 : ($style ? 1 : 0));
        };
        // Inside each group the best sellers of 90 days come first, then the newest (F-191).
        $sold = SalesRanking::units('design');
        $similar = self::perDesigner($others->filter(fn ($card) => $rank($card) > 0)
            ->sortBy([fn ($a, $b) => $rank($b) <=> $rank($a), fn ($a, $b) => ($sold[$b->id] ?? 0) <=> ($sold[$a->id] ?? 0),
                ['published', 'desc'], ['id', 'desc']])->values())
            ->take(self::ROW_LIMIT)->values();

        return ['same_designer' => $own->all(), 'similar' => $similar->all()];
    }

    private function topics(array $snapshot, ContentLocale $locale): array
    {
        $topics = DB::table('studio_topics')->get()->keyBy('id');
        $result = [];
        foreach (['style', 'topic'] as $kind) {
            $row = $topics->get($snapshot[$kind] ?? null);
            while ($row?->merged_into) $row = $topics->get($row->merged_into);
            if ($row) $result[$kind] = ['id' => $row->id, 'name' => $row->{$locale->locale} ?: $row->fa];
        }

        return $result;
    }

    private function designer(int $id, ContentLocale $locale): ?array
    {
        $row = PublicDesignerProfile::query($locale)->where('users.id', $id)
            ->select('users.id', 'users.avatar_id', 'dt.description')
            ->selectRaw(PublicDesignerProfile::name().' AS name')->selectRaw(PublicDesignerProfile::slug().' AS slug')->first();
        if (!$row) return null;
        $avatar = (new User(['avatar_id' => $row->avatar_id]))->getAvatarForApi();

        return ['name' => $row->name, 'slug' => $row->slug, 'avatar' => $avatar['url'] ?? null,
            'description' => trim(strip_tags($row->description ?? ''))];
    }
}
