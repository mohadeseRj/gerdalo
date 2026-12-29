<?php

namespace Modules\Users\Services;

use App\Services\ContentLocale;
use App\Support\InputText;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Services\CollectionShelf;
use Modules\Catalog\Services\PriceTables;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\StorefrontListing;

/** What a public designer page lists (F-438, F-441). No sales figure leaves this class. */
final class DesignerShowcase
{
    public const SORTS = ['newest', 'bestseller', 'price_asc', 'price_desc'];

    public const PER_PAGE = 24;

    private const TYPES = ['products' => 'ready', 'designs' => 'design'];

    public function __construct(private readonly StorefrontListing $listing, private readonly PriceTables $prices) {}

    /**
     * The designer's own tag, from their works or their own tag pages. Another designer's tag of the
     * same name plays no part, and an unknown or removed tag filters nothing.
     *
     * @return array{name: string, products: list<int>}|null
     */
    public function tag(int $designer, ?string $tag): ?array
    {
        $key = fn (string $value) => mb_strtolower(InputText::normalize($value));
        if (blank($tag)) return null;
        $wanted = $key($tag);
        $name = null;
        $products = [];
        $works = DB::table('studio_work_products as swp')->join('products', 'products.id', 'swp.product_id')
            ->where('products.designer_id', $designer)->get(['swp.product_id', 'swp.snapshot']);
        foreach ($works as $work) {
            foreach (json_decode($work->snapshot, true)['tags'] ?? [] as $candidate) {
                if ($key($candidate) !== $wanted) continue;
                $name = $candidate;
                $products[] = (int) $work->product_id;
            }
        }
        $table = CatalogTaxonomy::forType('tag')->getTable();
        $owned = DB::table("$table as entries")->join('content_translations as text', 'text.tag_id', 'entries.id')
            ->where('entries.designer_id', $designer)->whereNull('entries.deleted_at')->where('entries.is_active', true)
            ->where('entries.is_blocked', false)->get(['entries.id', 'text.name'])
            ->filter(fn ($row) => $key($row->name ?? '') === $wanted);
        if ($owned->isNotEmpty()) {
            $name ??= $owned->first()->name;
            array_push($products, ...DB::table('catalog_tag_product')->whereIn('tag_id', $owned->pluck('id'))
                ->pluck('product_id')->map(fn ($id) => (int) $id)->all());
        }

        return $name === null ? null : ['name' => $name, 'products' => array_values(array_unique($products))];
    }

    public function counts(ContentLocale $locale, int $designer, ?array $only = null): array
    {
        $counts = [];
        foreach (self::TYPES as $tab => $type) {
            $counts[$tab] = $this->listing->designer($locale, $this->prices, $designer, $type, [], $only)[0]->count();
        }

        return $counts;
    }

    public function works(ContentLocale $locale, int $designer, string $tab, string $sort, ?string $category, int $page, ?array $only): array
    {
        $type = self::TYPES[$tab];
        $filter = array_filter(['sort' => $sort === 'newest' ? null : $sort,
            // Only ready products have a category filter.
            'category' => $tab === 'products' ? $category : null]);
        [$list, $categories] = $this->listing->designer($locale, $this->prices, $designer, $type, $filter, $only);
        $last = max(1, (int) ceil($list->count() / self::PER_PAGE));
        $page = max(1, min($last, $page));
        $items = $list->forPage($page, self::PER_PAGE)->values();
        if ($type === 'ready') $items = ProductOffer::presentCards($items, $locale);
        $items = $items->map(function ($item) use ($type) {
            unset($item->description, $item->designer_name, $item->designer_slug);
            $item->kind = $type;

            return $item;
        });

        return ['data' => $items->all(), 'total' => $list->count(), 'current_page' => $page, 'last_page' => $last,
            'categories' => $tab === 'products' ? $categories : []];
    }

    /** Published collections of the designer that hold at least one product that can be bought (F-438). */
    public function collections(ContentLocale $locale, int $designer): array
    {
        return CollectionShelf::present(app(CollectionShelf::class)->all($locale, $designer));
    }
}
