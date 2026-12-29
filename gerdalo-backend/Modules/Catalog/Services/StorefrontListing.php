<?php

namespace Modules\Catalog\Services;

use App\Services\CatalogNameSearch;
use App\Services\ContentLocale;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Users\Services\PublicDesignerProfile;

final class StorefrontListing
{
    private array $options = [];
    private array $selected = [];
    private array $facets = [];
    private string $type;
    private string $locale;
    private Collection $categories;
    private array $aliases = [];
    private ?int $owner = null;
    private ?array $only = null;

    public function __invoke(Request $request, PriceTables $prices)
    {
        $locale = ContentLocale::fromRequest($request);
        $list = $this->build($request, $prices, $locale);
        $last = max(1, (int) ceil($list->count() / 24));
        $page = max(1, min($last, $this->number($request->query('page')) ?? 1));
        $items = $list->forPage($page, 24)->values();
        if ($this->type === 'ready') {
            $items = ProductOffer::presentCards($items, $locale);
        }

        return response()->json([
            'data' => $items, 'total' => $list->count(), 'current_page' => $page, 'last_page' => $last,
            'options' => $this->facets, 'selected' => array_map('array_keys', $this->selected),
        ])->header('Cache-Control', 'no-store');
    }

    /** The public card of every listed item of one type, keyed by the listing id. */
    public function cards(ContentLocale $locale, string $type, PriceTables $prices, ?string $model = null): Collection
    {
        return $this->build(new Request(['type' => $type, 'model' => $model]), $prices, $locale)->keyBy('id');
    }

    /**
     * The works of one designer for their public page, with the categories that hold some of them.
     *
     * @param list<int>|null $only products carrying the chosen tag
     * @return array{0: Collection, 1: list<array>}
     */
    public function designer(ContentLocale $locale, PriceTables $prices, int $designer, string $type, array $query = [], ?array $only = null): array
    {
        [$this->owner, $this->only] = [$designer, $only];
        try {
            $list = $this->build(new Request(['type' => $type] + $query), $prices, $locale);
        } finally {
            $this->owner = $this->only = null;
        }

        return [$list, array_values(array_filter($this->facets['category'] ?? [], fn ($option) => $option['count'] > 0))];
    }

    private function build(Request $request, PriceTables $prices, ContentLocale $locale): Collection
    {
        $this->options = $this->selected = $this->aliases = $this->facets = [];
        $this->locale = $locale->locale;
        $term = $request->query('q');
        $term = is_string($term) && mb_strlen($term) <= 200 ? trim($term) : '';
        $type = $request->query('type');
        $this->type = !$term && in_array($type, ['design', 'raw'], true) ? $type : 'ready';
        $this->categories = Category::publicQuery($locale)->orderBy('c.position')->orderBy('c.id')
            ->get(['c.id', 'c.parent_id', 'ct.name', 'ct.slug'])->keyBy('id');
        $categoryField = $this->type === 'design' ? 'printable_on' : 'category';
        foreach ($this->categories as $category) {
            $this->aliases[$category->slug] = $category->slug;
            $this->option($categoryField, $category->slug, $category->name, [
                'parent' => $this->categories->get($category->parent_id)?->slug,
            ]);
        }
        foreach (DB::table('content_translations')->whereIn('category_id', $this->categories->keys())
            ->where('status', 'published')->get(['category_id', 'slug']) as $translation) {
            $this->aliases[$translation->slug] ??= $this->categories[$translation->category_id]->slug;
        }
        if ($this->type !== 'design') {
            foreach (['color', 'size'] as $field) {
                foreach (CatalogVariantOptions::choices($field) as $choice) {
                    $this->option($field, $choice['key'], $choice['labels'][$this->locale] ?? $choice['labels']['en'],
                        ['swatch' => $choice['swatch']]);
                }
            }
        }

        $rows = $this->type === 'raw' ? $this->raw($prices) : $this->products($locale, $term);
        // "View all" of one raw product keeps only the designs allowed on it.
        $model = $request->query('model');
        if ($this->type === 'design' && is_string($model) && $model !== '') {
            $rows = $rows->where('model', $model)->values();
        }
        foreach ($this->options as $field => $options) {
            $value = $request->query($field);
            if (is_string($value)) {
                $keys = explode(',', $value);
                if ($field === $categoryField) {
                    $keys = array_map(fn ($key) => $this->aliases[$key] ?? $key, $keys);
                }
                $this->selected[$field] = array_intersect_key($options, array_flip($keys));
            }
        }
        $min = $this->number($request->query('min_price'));
        $max = $this->number($request->query('max_price'));
        if ($min !== null && $max !== null && $min > $max) {
            $min = $max = null;
        }
        $discount = $this->type === 'ready' && $request->query('discount') === '1';
        $stock = $this->type !== 'design' && $request->query('in_stock') === '1';
        $sort = $request->query('sort');
        if ($this->type !== 'ready' && in_array($sort, ['discount', 'rating'], true)) $sort = null;
        $sold = SalesRanking::units($this->type);
        $rated = $sort === 'rating' ? DB::table('catalog_reviews')->where('subject_type', 'ready')->whereNotNull('published_rating')
            ->groupBy('subject_id')->selectRaw('subject_id, AVG(published_rating) AS average')->pluck('average', 'subject_id') : collect();
        $cards = [];
        $matches = [];
        $seen = [];
        $available = [];
        foreach ($rows as $row) {
            foreach ($row->values as $field => $keys) {
                foreach ($keys as $key) $available[$field][$key] = true;
            }
            $id = $row->id;
            $values = $row->values;
            unset($row->values);
            $failed = [];
            foreach ($values as $field => $keys) {
                if (!empty($this->selected[$field]) && !array_intersect($keys, array_keys($this->selected[$field]))) {
                    $failed[] = $field;
                }
            }
            if (($stock || $discount || !empty($this->selected['color']) || !empty($this->selected['size'])) && !$row->is_purchasable) {
                continue;
            }
            if ($discount && !$row->has_discount) continue;
            $inRange = !($min !== null || $max !== null) || ($row->final_price !== null &&
                ($min === null || $row->final_price >= $min) && ($max === null || $row->final_price <= $max));
            foreach ($values as $field => $keys) {
                if (!$inRange || ($failed && $failed !== [$field])) continue;
                foreach ($keys as $key) {
                    if (isset($this->options[$field][$key]) && !isset($seen[$field][$key][$id])) {
                        $seen[$field][$key][$id] = true;
                        $this->options[$field][$key]['count']++;
                    }
                }
            }
            if ($failed) continue;
            if ($this->type === 'design') $matches[$id][] = $row;
            $current = $cards[$id] ?? null;
            if (!$current || $this->prefer($row, $current, $discount)) {
                $cards[$id] = $row;
            }
        }
        foreach ($cards as $id => $card) {
            if (($min !== null && $card->final_price < $min) || ($max !== null && $card->final_price > $max)
                || ($card->final_price === null && ($min !== null || $max !== null))) {
                unset($cards[$id]);
                continue;
            }
            if ($this->type === 'design') {
                $card->models = collect($matches[$id])->unique('model')->map(fn ($variant) => [
                    'slug' => $variant->model, 'name' => $variant->model_name,
                ])->values();
            }
        }
        foreach ($cards as $id => $card) {
            $card->sold = $sold[$id] ?? 0;
            // Without a review it is zero, so it comes after every rated product (F-117).
            if ($sort === 'rating') $card->rating_average = (float) ($rated[$id] ?? 0);
        }
        $list = collect($cards)->sortBy([
            ['is_purchasable', 'desc'],
            ...($term && (!$sort || $sort === 'relevance') ? [['relevance', 'desc']] : []),
            ...match ($sort) {
                'price_asc' => [['final_price', 'asc']],
                'price_desc' => [['final_price', 'desc']],
                'discount' => [['discount_percent', 'desc']],
                'bestseller' => [['sold', 'desc']],
                'rating' => [['rating_average', 'desc']],
                default => [],
            },
            ['published', 'desc'], ['id', 'desc'],
        ])->values();
        // Home rail of /products: purchasable only, at most three designs per designer, twelve cards.
        if ($request->query('hub') === '1') {
            // The bestseller row holds sold products only and hides below three of them (F-097).
            if ($sort === 'bestseller') {
                $list = $list->filter(fn ($card) => $card->is_purchasable && $card->sold > 0);
                if ($list->count() < SalesRanking::MINIMUM_ITEMS) $list = collect();
            }
            $perDesigner = [];
            $list = $list->filter(function ($card) use (&$perDesigner) {
                if (!$card->is_purchasable) return false;
                return $this->type !== 'design' || ($perDesigner[$card->designer_id] = ($perDesigner[$card->designer_id] ?? 0) + 1) <= 3;
            })->take(12)->values();
        }
        foreach ($this->options as $field => $options) {
            $visible = array_filter($options, fn ($option) => $option['count'] || isset($this->selected[$field][$option['value']]));
            if ($visible || !empty($available[$field]) || $field === 'category') {
                if (!in_array($field, ['category', 'printable_on'])) {
                    $options = array_intersect_key($options, $available[$field] ?? []) + ($this->selected[$field] ?? []);
                }
                if ($options) $this->facets[$field] = array_values($options);
            }
        }

        // Sales and the designer's share only order the list; neither leaves the server (F-437).
        return $list->each(function ($card) {
            unset($card->sold, $card->designer_share_toman, $card->base_price_toman);
        });
    }

    private function sizeKey(?string $label): ?string
    {
        if (!$label) return null;
        foreach ($this->options['size'] ?? [] as $option) {
            if (strcasecmp($option['label'], $label) === 0) return $option['value'];
        }
        return $label;
    }

    private function number(mixed $value): ?int
    {
        return is_string($value) && ctype_digit($value) && strlen($value) <= 16 ? (int) $value : null;
    }

    private function option(string $field, string $key, string $name, array $extra = []): void
    {
        $this->options[$field][$key] = ['value' => $key, 'label' => $name, 'count' => 0] + $extra;
    }

    private function category(?int $id): array
    {
        $keys = [];
        while ($category = $this->categories->get($id)) {
            if (in_array($category->slug, $keys, true)) break;
            $keys[] = $category->slug;
            $id = $category->parent_id;
        }
        return $keys;
    }

    private function prefer(object $row, object $current, bool $discount): bool
    {
        if ($row->is_purchasable !== $current->is_purchasable) return $row->is_purchasable;
        if ($discount && $row->discount_percent !== $current->discount_percent) {
            return $row->discount_percent > $current->discount_percent;
        }
        if ($this->type === 'design') return $row->final_price < $current->final_price;
        return $row->preferred && !$current->preferred;
    }

    private function products(ContentLocale $locale, string $term): Collection
    {
        $query = ProductOffer::query($locale, allVariants: true)
            ->leftJoin('users as seller', 'seller.id', 'products.designer_id')
            ->where(fn ($q) => $q->whereNull('products.designer_id')->orWhere(fn ($owner) => $owner
                ->where('seller.designer_status', 'approved')->where('seller.is_active', true)->whereNull('seller.deleted_at')))
            ->addSelect('products.published_at as published', 'products.designer_id', 'displayed.size as size_label')
            ->orderBy('displayed.id');
        PublicDesignerProfile::translate($query, $locale, 'seller.id', 'artist');
        $query->selectRaw(PublicDesignerProfile::name('artist').' AS designer_name')
            ->selectRaw(PublicDesignerProfile::slug('artist').' AS designer_slug');
        if ($this->owner !== null) $query->where('products.designer_id', $this->owner);
        if ($this->only !== null) $query->whereIn('products.id', $this->only);
        $query->where(fn ($q) => $q->whereNull('models.category_id')->orWhereNotNull('categories.id'));
        if ($term !== '') {
            CatalogNameSearch::apply($query, $term, 'pt.name', 'pt.title');
            $query->selectRaw('CASE WHEN pt.name = ? THEN 2 WHEN pt.name LIKE ? THEN 1 ELSE 0 END AS relevance',
                [$term, $term.'%']);
        }
        if ($this->type === 'design') {
            $query->join('studio_work_products as swp', 'swp.product_id', 'products.id')
                ->join('design_versions as file', 'file.id', 'products.design_version_id')
                ->where('file.review_status', 'approved')->where('swp.customizable', true)->where('swp.stopped', false)
                ->whereIn('swp.product_model_id', ProductModel::publishedRaw()->select('id'))
                ->join('product_models as raw', 'raw.id', 'swp.product_model_id')
                ->join('studio_works as work', 'work.id', 'swp.studio_work_id')->whereNull('work.deleted_at')
                ->join('catalog_raw_model_translations as raw_text', 'raw_text.product_model_id', 'raw.id')
                ->where('raw_text.locale', $this->locale)
                ->addSelect('raw_text.name as model_name', 'raw.slug as model', 'swp.snapshot',
                    'swp.studio_work_id', 'products.design_version_id', 'work.slug as design_slug');
            foreach (DB::table('studio_topics')->whereNull('merged_into')->orderBy('id')->get() as $topic) {
                $this->option($topic->kind, $topic->id, $topic->{$this->locale} ?: $topic->fa);
            }
        }
        return $query->get()->map(function ($row) {
            unset($row->description);
            $row->is_purchasable = (bool) $row->is_purchasable;
            $row->price_incomplete = (bool) ($row->price_incomplete ?? false);
            $row->final_price = $row->final_price === null ? null : (int) $row->final_price;
            $row->discount_percent = (int) $row->discount_percent;
            $row->has_discount = $row->original_price > $row->final_price;
            $row->values = ['designer' => [(string) $row->designer_id]];
            if ($row->designer_name) $this->option('designer', $row->designer_id, $row->designer_name);
            $category = $this->category($row->category_id);
            if ($this->type === 'design') {
                $snapshot = json_decode($row->snapshot, true);
                $row->id = $row->studio_work_id;
                $row->slug = $row->design_slug;
                unset($row->design_slug);
                $row->name = $this->locale === 'en' ? ($snapshot['english'] ?? $row->name) : ($snapshot['name'] ?? $row->name);
                $row->main_image_url = '/api/v1/studio-gallery/'.$row->design_version_id;
                $row->values += ['printable_on' => $category, 'style' => [$snapshot['style'] ?? null], 'topic' => [$snapshot['topic'] ?? null]];
                $row->has_discount = false;
                $row->discount_percent = 0;
                $row->original_price = null;
                unset($row->snapshot);
            } else {
                $row->values += ['category' => $category, 'size' => [$this->sizeKey($row->size_label)], 'color' => [$row->color_key]];
            }
            return $row;
        });
    }

    private function raw(PriceTables $prices): Collection
    {
        $models = ProductModel::publishedRaw()->where('studio_generated', false)
            ->join('catalog_raw_model_translations as text', 'text.product_model_id', 'product_models.id')
            ->where('text.locale', $this->locale)->whereNotNull('text.name')->whereNotNull('text.description')
            ->with(['variants' => fn ($q) => $q->where('is_active', true)->where('selection_enabled', true)->orderBy('id')])
            ->get(['product_models.*', 'text.name as localized']);
        $photos = \Modules\Catalog\Http\Controllers\RawCatalogController::photoRows($models->modelKeys())->groupBy('product_model_id');
        return $models->flatMap(function ($model) use ($prices, $photos) {
            $images = $photos->get($model->id, collect());
            $default = \Modules\Catalog\Http\Controllers\RawCatalogController::defaultPhoto($images);
            if (!$default) return [];
            $coordinates = $model->raw_settings ? app(RawCatalogInventory::class)->coordinates($model->raw_settings) : [];
            return $model->variants->map(function ($variant) use ($model, $prices, $images, $default, $coordinates) {
                $color = $coordinates[$variant->raw_combination_key]['color_key'] ?? $variant->color_key;
                return (object) [
                    'id' => $model->id, 'slug' => $model->slug, 'name' => $model->localized,
                    'published' => $model->created_at, 'variant_id' => $variant->id, 'preferred' => false,
                    'main_image_url' => $images->firstWhere('color_key', $color)?->url ?? $default->url,
                    'final_price' => $prices->estimate($model, $variant, null)['unit'],
                    'is_purchasable' => $model->price_ready && $variant->stock > $variant->reserved_stock,
                    'price_incomplete' => !$model->price_ready, 'has_discount' => false, 'discount_percent' => 0,
                    'values' => ['category' => $this->category($model->category_id), 'color' => [$color], 'size' => [$this->sizeKey($variant->size)]],
                ];
            });
        });
    }
}