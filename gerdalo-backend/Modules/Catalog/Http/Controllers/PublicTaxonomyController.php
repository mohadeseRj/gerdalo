<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Catalog\Services\CatalogHtmlSanitizer;
use Modules\Catalog\Services\CatalogFilters;
use Modules\Catalog\Services\CollectionShelf;
use Modules\Catalog\Services\SalesRanking;
use Modules\Users\Models\User;
use Modules\Users\Services\PublicDesignerProfile;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\PublicTaxonomy;

final class PublicTaxonomyController
{
    private const SORTS = ['newest', 'bestseller', 'price_asc', 'price_desc'];

    public function __construct(private readonly CatalogFilters $filters, private readonly CollectionShelf $shelf) {}

    public function adminCollection(Request $request, string $slug): JsonResponse
    {
        return $this->show($request, 'collection', $slug);
    }

    public function designerCollection(Request $request, string $designerSlug, string $slug): JsonResponse
    {
        return $this->show($request, 'collection', $slug, $designerSlug);
    }

    public function designerTag(Request $request, string $designerSlug, string $slug): JsonResponse
    {
        return $this->show($request, 'tag', $slug, $designerSlug);
    }

    private function show(Request $request, string $type, string $slug, ?string $designerSlug = null): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $query = PublicTaxonomy::query($type, $locale);
        $type === 'collection' ? $query->whereRaw(PublicTaxonomy::localized('slug').' = ?', [$slug]) : $query->where('et.slug', $slug);
        if ($designerSlug === null) {
            $query->whereNull('entries.designer_id');
        } elseif ($type === 'collection') {
            $query->whereRaw(PublicDesignerProfile::slug('dt').' = ?', [$designerSlug]);
        } else {
            $query->where('dt.slug', $designerSlug);
        }
        if ($type === 'collection') {
            $query->addSelect('et.description', 'entries.image_path', 'entries.seo');
        }
        $entry = $query->first();
        abort_unless($entry, 404);
        if ($type === 'collection') {
            return $this->collection($request, $locale, $entry);
        }
        $data = $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']] + CatalogFilters::INPUT);
        $paths = PublicTaxonomy::localizations($type, $entry);
        $products = ProductOffer::query($locale)
            ->join("catalog_{$type}_product as membership", 'membership.product_id', 'products.id')
            ->where("membership.{$type}_id", $entry->id);
        if ($entry->designer_id !== null) {
            $products->where('products.designer_id', $entry->designer_id);
        }
        $section = "designer_{$type}s";
        $this->filters->apply($products, $section, $locale, $data['filters'] ?? []);
        $products = $products->orderBy('products.id')->paginate(24, page: $data['page'] ?? 1)
            ->withQueryString();
        $products->setCollection(ProductOffer::presentCards($products->getCollection(), $locale));
        $data = [
            'name' => $entry->name,
            'designer_name' => $entry->designer_name,
            'slug' => $entry->slug,
            'path' => PublicTaxonomy::path($type, $entry),
            'locale' => $locale->locale,
            'available_locales' => array_keys($paths),
            'localized_paths' => $paths,
            'is_indexable' => (bool) $entry->is_indexable,
            'products' => $products,
        ];

        return $this->reply($data);
    }

    /** The collection page (F-447, F-448). With `intro`, only what stands when the products cannot be read. */
    private function collection(Request $request, ContentLocale $locale, object $entry): JsonResponse
    {
        $data = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1', 'max:1000000'],
            'sort' => ['sometimes', 'nullable', Rule::in(self::SORTS)],
            'category' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'intro' => ['sometimes', 'boolean'],
        ] + CatalogFilters::INPUT);
        $paths = PublicTaxonomy::localizations('collection', $entry);
        $designer = $entry->designer_id === null ? null : (int) $entry->designer_id;
        $base = ProductOffer::query($locale)
            ->join('catalog_collection_product as membership', 'membership.product_id', 'products.id')
            ->where('membership.collection_id', $entry->id)
            ->addSelect('products.published_at as added_at')
            ->orderBy('membership.position')->orderBy('products.id');
        CollectionShelf::constrainSellers($base);
        if ($designer !== null) {
            $base->where('products.designer_id', $designer);
        }
        $seo = json_decode($entry->seo ?? 'null', true)[$locale->locale] ?? [];
        $avatar = $designer === null ? null : (new User(['avatar_id' => DB::table('users')->where('id', $designer)->value('avatar_id')]))->getAvatarForApi();
        $result = [
            'id' => (int) $entry->id,
            'name' => $entry->name,
            'designer_name' => $entry->designer_name,
            'designer' => $designer === null ? null : ['name' => $entry->designer_name,
                'path' => '/designers/'.rawurlencode($entry->designer_slug), 'avatar_url' => $avatar['url'] ?? null],
            'slug' => $entry->slug,
            'path' => PublicTaxonomy::path('collection', $entry),
            'locale' => $locale->locale,
            'available_locales' => array_keys($paths),
            'localized_paths' => $paths,
            'is_indexable' => (bool) $entry->is_indexable,
            'image_url' => CollectionShelf::url($entry->image_path),
            'description' => CatalogHtmlSanitizer::forDisplay($entry->description),
            'seo' => [
                'title' => filled($seo['title'] ?? null) ? $seo['title']
                    : ($entry->designer_name ? "$entry->name | $entry->designer_name" : $entry->name),
                'description' => filled($seo['description'] ?? null) ? $seo['description']
                    : (Str::limit(Str::squish(strip_tags($entry->description ?? '')), 160, '') ?: $entry->name),
            ],
        ];
        if ($request->boolean('intro')) {
            return $this->reply($result + ['products_count' => (clone $base)->count(),
                'fallback_image_url' => (clone $base)->first()?->main_image_url]);
        }

        $all = $base->get();
        $result += ['products_count' => $all->count(), 'fallback_image_url' => $all->first()?->main_image_url];
        $unavailable = !$all->contains(fn (object $row) => (bool) $row->is_purchasable);
        // A category is offered only when the collection holds more than one (F-447).
        $categories = $all->filter(fn (object $row) => $row->category_name !== null)->unique('related_category_id')
            ->map(fn (object $row) => ['value' => (int) $row->related_category_id, 'label' => $row->category_name])->values()->all();
        $section = $designer === null ? 'collections' : 'designer_collections';
        $filtered = clone $base;
        $this->filters->apply($filtered, $section, $locale, $data['filters'] ?? []);
        $rows = $filtered->get();
        if ($data['category'] ?? null) {
            $rows = $rows->where('related_category_id', (int) $data['category']);
        }
        $sort = $data['sort'] ?? null;
        $sold = $sort === 'bestseller' ? SalesRanking::units('ready') : [];
        // Products that can be bought come first in every order; the builder's order breaks ties.
        $rows = $rows->values()->sortBy([
            fn (object $a, object $b) => (int) $b->is_purchasable <=> (int) $a->is_purchasable,
            fn (object $a, object $b) => match ($sort) {
                'newest' => $b->added_at <=> $a->added_at,
                'bestseller' => ($sold[$b->id] ?? 0) <=> ($sold[$a->id] ?? 0),
                'price_asc' => ($a->final_price ?? PHP_INT_MAX) <=> ($b->final_price ?? PHP_INT_MAX),
                'price_desc' => ($b->final_price ?? 0) <=> ($a->final_price ?? 0),
                default => 0,
            },
        ])->values();
        $last = max(1, (int) ceil($rows->count() / 24));
        $page = min((int) ($data['page'] ?? 1), $last);
        $items = $rows->forPage($page, 24)->values();
        $items->each(function (object $row) {
            unset($row->added_at);
        });

        return $this->reply($result + [
            'products' => ['data' => ProductOffer::presentCards($items, $locale), 'total' => $rows->count(),
                'current_page' => $page, 'last_page' => $last, 'per_page' => 24],
            'unavailable' => $unavailable,
            'categories' => count($categories) > 1 ? $categories : [],
            'others' => $this->shelf->others($locale, $designer, (int) $entry->id),
        ]);
    }

    /** Gerdalo's collections (F-446). */
    public function index(Request $request): JsonResponse
    {
        $page = (int) ($request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']])['page'] ?? 1);
        $cards = $this->shelf->all(ContentLocale::fromRequest($request), null);
        $last = max(1, (int) ceil($cards->count() / 24));
        $page = min($page, $last);

        return $this->reply(['data' => CollectionShelf::present($cards->forPage($page, 24)->values()),
            'total' => $cards->count(), 'current_page' => $page, 'last_page' => $last]);
    }

    /** One visit of a collection page, counted for its designer only (F-346). */
    public function view(Request $request): Response
    {
        $id = (int) $request->validate(['id' => ['required', 'integer', 'min:1']])['id'];
        if (PublicTaxonomy::query('collection', ContentLocale::fromRequest($request))->where('entries.id', $id)->exists()) {
            $day = now('Asia/Tehran')->toDateString();
            DB::table('catalog_collection_views')->insertOrIgnore(['collection_id' => $id, 'day' => $day, 'views' => 0]);
            DB::table('catalog_collection_views')->where('collection_id', $id)->where('day', $day)->increment('views');
        }

        return response()->noContent();
    }

    private function reply(array $data): JsonResponse
    {
        return response()->json($data)->header('Cache-Control', 'no-store');
    }

    public function sitemap(Request $request): JsonResponse
    {
        $page = $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']]);
        $locale = ContentLocale::fromRequest($request);
        $entries = PublicTaxonomy::query('collection', $locale)->whereNull('entries.designer_id')->orderBy('entries.id')
            ->paginate(100, page: $page['page'] ?? 1)->through(fn (object $entry) => [
                'path' => PublicTaxonomy::path('collection', $entry),
                'updated_at' => $entry->updated_at,
                'is_indexable' => (bool) $entry->is_indexable,
            ]);

        return response()->json($entries)->header('Cache-Control', 'no-store');
    }
}
