<?php

namespace Modules\Catalog\Services;

use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Category;
use Modules\Media\Models\Media;
use Modules\Users\Services\PublicDesignerProfile;

/** Public data of the ready product page beyond the offer itself. */
final class ProductPage
{
    private const ROW_LIMIT = 12;

    public function __construct(private readonly CatalogProductAttributes $attributes, private readonly CatalogCategoryFilters $filters) {}

    /** The same key in every language, so a shared or notified address opens the same color. */
    public static function colorKey(?string $label): ?string
    {
        if (!filled($label)) return null;
        foreach (CatalogVariantOptions::choices('color') as $choice) {
            foreach ([$choice['key'], ...array_values($choice['labels'])] as $known) {
                if (mb_strtolower((string) $known) === mb_strtolower($label)) return $choice['key'];
            }
        }

        return mb_strtolower($label);
    }

    public static function sizeKey(?string $label): ?string
    {
        if (!filled($label)) return null;
        foreach (CatalogVariantOptions::choices('size') as $choice) {
            foreach ([$choice['key'], ...array_values($choice['labels'])] as $known) {
                if (strcasecmp((string) $known, $label) === 0) return $choice['key'];
            }
        }

        return mb_strtolower($label);
    }

    /** Options and descriptive data of one public product. */
    public function details(int $productId, ContentLocale $locale): array
    {
        $product = ProductOffer::query($locale)->where('products.id', $productId)->first();
        abort_unless($product, 404);
        $colorChoices = array_column(CatalogVariantOptions::choices('color'), null, 'key');
        $sizeOrder = array_flip(array_column(CatalogVariantOptions::choices('size'), 'key'));
        $variants = ProductOffer::variants($productId, $locale);
        $base = DB::table('catalog_variants')->whereIn('id', $variants->pluck('id'))->get(['id', 'color', 'size'])->keyBy('id');
        $colors = [];
        $keys = [];
        foreach ($variants as $variant) {
            $color = $variant->color_key ?? self::colorKey($base[$variant->id]->color ?? $variant->color);
            $keys[$variant->id] = ['color' => $color, 'size' => self::sizeKey($base[$variant->id]->size ?? $variant->size)];
            if ($color !== null) {
                $choice = $colorChoices[$color] ?? null;
                $colors[$color] ??= [
                    'key' => $color,
                    'label' => $choice['labels'][$locale->locale] ?? $variant->color ?? $color,
                    'swatch' => $choice['swatch'] ?? $color,
                ];
            }
        }

        $record = DB::table('products')->where('id', $product->id)->first(['product_model_id', 'designer_id']);
        $sourceId = DB::table('catalog_variants as v')->join('catalog_variants as source', 'source.id', 'v.source_variant_id')
            ->where('v.product_model_id', $record->product_model_id)->value('source.product_model_id') ?? $record->product_model_id;
        $source = DB::table('product_models')->where('id', $sourceId)->first(['category_id', 'raw_settings']);
        $settings = json_decode($source?->raw_settings ?? '[]', true) ?: [];
        $category = $source?->category_id ? Category::find($source->category_id) : null;
        $defaults = $category?->model_defaults ?? [];

        $about = DB::table('catalog_raw_model_translations')->where('product_model_id', $sourceId)
            ->where('locale', $locale->locale)->value('description');
        $intro = collect([$about, $product->description])
            ->map(fn ($text) => trim((string) $text))->filter()->unique()
            ->map(fn ($text) => CatalogHtmlSanitizer::forDisplay($text))->values();

        $image = !empty($defaults['size_image_id'])
            ? Media::query()->public()->find($defaults['size_image_id'])?->url : null;

        return [
            'variant_keys' => (object) $keys,
            'slugs' => (object) ContentLocale::publishedTranslations('product', $productId)->pluck('translation.slug', 'translation.locale')->all(),
            'color_choices' => array_values($colors),
            'sizes' => $variants->filter(fn ($v) => $keys[$v->id]['size'] !== null)->unique(fn ($v) => $keys[$v->id]['size'])
                ->sortBy(fn ($v) => $sizeOrder[$keys[$v->id]['size']] ?? PHP_INT_MAX)
                ->map(fn ($v) => ['key' => $keys[$v->id]['size'], 'label' => $v->size])->values(),
            'designer' => $this->designer($record->designer_id, $locale),
            'design_name' => $this->designName($product->id, $locale),
            'design_tags' => array_values(json_decode(DB::table('studio_work_products')->where('product_id', $product->id)
                ->value('snapshot') ?? '[]', true)['tags'] ?? []),
            'category_path' => $this->categoryPath($product->category_id, $locale),
            'intro' => $intro,
            'specifications' => $this->specifications($category, $settings,
                $category ? $this->attributes->present($product->id, $category->id) : [], $locale),
            'size_guide' => filled($defaults['sizes'] ?? null) || $image
                ? ['text' => $defaults['sizes'] ?? '', 'image' => $image] : null,
            'preparation_days' => isset($defaults['days']) ? (int) $defaults['days'] : null,
        ];
    }

    /** The product rows under the buy box, without repeats and without unavailable items. */
    public function rows(int $productId, ContentLocale $locale): array
    {
        $product = ProductOffer::query($locale)->where('products.id', $productId)->first();
        abort_unless($product, 404);
        $record = DB::table('products')->where('id', $productId)->first(['designer_id', 'design_version_id']);
        $seen = [$productId => true];
        $take = function (Collection $rows, int $minimum = 1) use (&$seen, $locale) {
            $picked = $rows->filter(fn ($row) => $row->is_purchasable && !isset($seen[$row->id]))
                ->take(self::ROW_LIMIT)->values();
            if ($picked->count() < $minimum) return [];
            foreach ($picked as $row) $seen[$row->id] = true;

            return ProductOffer::presentCards($picked, $locale)->map(function ($card) {
                $card->is_purchasable = (bool) $card->is_purchasable;
                unset($card->description);

                return $card;
            })->all();
        };
        $newest = fn () => ProductOffer::query($locale)->where('products.id', '!=', $productId)
            ->orderByDesc('products.published_at')->orderByDesc('products.id');

        $sameDesign = [];
        if ($record->design_version_id) {
            $design = DB::table('design_versions')->where('id', $record->design_version_id)->value('design_id');
            $sameDesign = $take($newest()->whereIn('products.design_version_id', fn (Builder $q) => $q->select('id')
                ->from('design_versions')->where('design_id', $design))->get());
        }

        $similar = $this->chosen('product_related', $productId, $locale);
        if ($similar->isEmpty()) {
            $candidates = $newest()->where('models.category_id', $product->related_category_id)->limit(200)->get();
            $topics = $this->topics([$productId, ...$candidates->pluck('id')]);
            $own = $topics[$productId] ?? [];
            // Stable sort: matching style or topic first, newest first inside each group.
            $similar = $candidates->sortByDesc(fn ($row) => count(array_intersect_assoc($own, $topics[$row->id] ?? [])))->values();
        }
        $similar = $take($similar);

        $designer = $record->designer_id ? $take($newest()->where('products.designer_id', $record->designer_id)->limit(60)->get()) : [];
        // The admin's picks first, then what was bought together most often (F-153).
        $together = DB::table('catalog_co_purchases')->where('product_id', $productId)
            ->orderByDesc('orders')->orderBy('related_product_id')->pluck('related_product_id');
        $companions = $take($this->chosen('product_companions', $productId, $locale)
            ->concat($this->ordered($together, $locale))->unique('id')->values(), 2);

        return ['same_design' => $sameDesign, 'similar' => $similar, 'designer' => $designer, 'companions' => $companions];
    }

    private function chosen(string $table, int $productId, ContentLocale $locale): Collection
    {
        return $this->ordered(DB::table($table)->where('product_id', $productId)->orderBy('position')->orderBy('related_product_id')
            ->pluck('related_product_id'), $locale);
    }

    private function ordered(Collection $ids, ContentLocale $locale): Collection
    {
        if ($ids->isEmpty()) return collect();
        $order = $ids->flip();

        return ProductOffer::query($locale)->whereIn('products.id', $ids)->get()->sortBy(fn ($row) => $order[$row->id])->values();
    }

    private function topics(array $ids): array
    {
        return DB::table('studio_work_products')->whereIn('product_id', $ids)->get(['product_id', 'snapshot'])
            ->mapWithKeys(function ($row) {
                $snapshot = json_decode($row->snapshot, true);

                return [$row->product_id => array_filter(['style' => $snapshot['style'] ?? null, 'topic' => $snapshot['topic'] ?? null])];
            })->all();
    }

    private function designer(?int $id, ContentLocale $locale): ?array
    {
        if (!$id) return null;
        $query = DB::table('users')->where('users.id', $id)->where('users.is_active', true)
            ->where('users.designer_status', 'approved')->whereNull('users.deleted_at');
        PublicDesignerProfile::translate($query, $locale, 'users.id', 'artist');
        $row = $query->selectRaw(PublicDesignerProfile::name('artist').' AS name')
            ->selectRaw(PublicDesignerProfile::slug('artist').' AS slug')->first();

        return $row && filled($row->name) ? ['name' => $row->name, 'slug' => $row->slug] : null;
    }

    private function designName(int $productId, ContentLocale $locale): ?string
    {
        $snapshot = json_decode(DB::table('studio_work_products')->where('product_id', $productId)->value('snapshot') ?? '[]', true);
        $name = $locale->locale === 'en' ? ($snapshot['english'] ?? null) : null;

        return $name ?: ($snapshot['name'] ?? null);
    }

    public function categoryPath(?int $id, ContentLocale $locale): array
    {
        $categories = Category::publicQuery($locale)->get(['c.id', 'c.parent_id', 'ct.name', 'ct.slug'])->keyBy('id');
        $path = [];
        while (($category = $categories->get($id)) && !isset($path[$id])) {
            $path[$id] = ['name' => $category->name, 'slug' => $category->slug];
            $id = $category->parent_id;
        }

        return array_reverse(array_values($path));
    }

    /** One table for a raw model and the ready products made from it (F-168). */
    public function specifications(?Category $category, array $settings, array $attributes, ContentLocale $locale): array
    {
        $values = $settings['specifications'] ?? [];
        $rows = [];
        foreach ($category?->model_defaults['specs'] ?? array_keys($values) as $name) {
            if (filled($values[$name] ?? null)) $rows[] = ['name' => $name, 'value' => (string) $values[$name]];
        }
        if (!$category) return $rows;

        $definitions = array_column($this->filters->definitions($category->id), null, 'id');
        foreach ($attributes as $entry) {
            $field = $definitions[$entry['filter_id']] ?? null;
            if (!$field) continue;
            $value = $entry['value'];
            if (is_bool($value)) $value = $locale->locale === 'fa' ? ($value ? 'دارد' : 'ندارد') : ($value ? 'Yes' : 'No');
            if (is_array($value)) {
                $labels = array_column($field['options'], 'labels', 'id');
                $value = implode($locale->locale === 'fa' ? '، ' : ', ',
                    array_filter(array_map(fn ($id) => $labels[$id][$locale->locale] ?? null, $value)));
            }
            $name = $field['labels'][$locale->locale] ?? null;
            if (filled($name) && filled($value)) $rows[] = ['name' => $name, 'value' => (string) $value];
        }

        return $rows;
    }
}
