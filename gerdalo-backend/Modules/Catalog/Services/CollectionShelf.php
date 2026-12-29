<?php

namespace Modules\Catalog\Services;

use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * The public cards of collections (F-446, F-453). A collection is listed only while something in it
 * can be bought; its count covers every product a visitor can open.
 */
final class CollectionShelf
{
    public const OTHERS = 6;

    /** A suspended designer's products leave the Gerdalo collections too (F-453). */
    public static function constrainSellers(Builder $query): void
    {
        $query->where(fn (Builder $owner) => $owner->whereNull('products.designer_id')
            ->orWhereExists(fn (Builder $seller) => $seller->selectRaw('1')->from('users as maker')
                ->whereColumn('maker.id', 'products.designer_id')->where('maker.designer_status', 'approved')
                ->where('maker.is_active', true)->whereNull('maker.deleted_at')));
    }

    /**
     * Gerdalo's collections, or one designer's, in the order they are listed.
     *
     * @return Collection<int, array>
     */
    public function all(ContentLocale $locale, ?int $designer): Collection
    {
        $query = PublicTaxonomy::query('collection', $locale)
            ->addSelect('entries.image_path', 'entries.position', 'entries.published_at', 'entries.created_at');
        $designer === null ? $query->whereNull('entries.designer_id') : $query->where('entries.designer_id', $designer);
        $entries = $query->orderBy('entries.position')->orderByDesc('entries.id')->get();
        $members = $this->members($locale, $entries->pluck('id')->all());

        return $entries->map(function (object $entry) use ($members) {
            $products = $members->get($entry->id, collect());
            if (!$products->contains(fn (object $product) => (bool) $product->purchasable)) return null;

            return ['id' => (int) $entry->id, 'name' => $entry->name, 'path' => PublicTaxonomy::path('collection', $entry),
                'products_count' => $products->count(),
                'image_url' => self::url($entry->image_path), 'fallback_image_url' => $products->first()->image,
                'categories' => $products->pluck('category_id')->filter()->unique()->values()->all(),
                'since' => $entry->published_at ?? $entry->created_at];
        })->filter()->values();
    }

    /** Up to six other collections, those sharing the most product categories first, then the newest (F-447). */
    public function others(ContentLocale $locale, ?int $designer, int $current): array
    {
        $own = $this->members($locale, [$current])->get($current, collect())->pluck('category_id')->filter()->unique()->all();

        return self::present($this->all($locale, $designer)->reject(fn (array $card) => $card['id'] === $current)
            ->sortBy([
                fn (array $a, array $b) => count(array_intersect($b['categories'], $own)) <=> count(array_intersect($a['categories'], $own)),
                fn (array $a, array $b) => [$b['since'], $b['id']] <=> [$a['since'], $a['id']],
            ])->take(self::OTHERS)->values());
    }

    /** @param Collection<int, array> $cards */
    public static function present(Collection $cards): array
    {
        return $cards->map(fn (array $card) => array_diff_key($card, ['id' => 1, 'categories' => 1, 'since' => 1]))->values()->all();
    }

    public static function url(?string $path): ?string
    {
        return $path ? Storage::disk(config('catalog.images.disk'))->url($path) : null;
    }

    /** Membership and ownership are shared by the shelf and search. */
    public static function publicMembers(ContentLocale $locale): Builder
    {
        $query = ProductOffer::visibleIn($locale)
            ->join('catalog_collection_product as membership', 'membership.product_id', 'products.id')
            ->join('catalog_collections as holder', 'holder.id', 'membership.collection_id')
            ->where(fn (Builder $owner) => $owner->whereNull('holder.designer_id')
                ->orWhereColumn('holder.designer_id', 'products.designer_id'));
        self::constrainSellers($query);

        return $query;
    }

    public static function purchasableIds(ContentLocale $locale): Builder
    {
        return self::publicMembers($locale)
            ->join('catalog_variants as v', 'v.product_model_id', 'products.product_model_id')
            ->whereRaw(ProductOffer::purchasableSql('v'))->select('holder.id');
    }

    /** The visible products of each collection in the builder's order. */
    private function members(ContentLocale $locale, array $ids): Collection
    {
        if (!$ids) return collect();
        $query = self::publicMembers($locale)->whereIn('holder.id', $ids);

        return $query->orderBy('membership.position')->orderBy('products.id')
            ->select('holder.id as collection_id')
            ->selectRaw('(SELECT base.category_id FROM product_models AS base WHERE base.id = products.product_model_id) AS category_id')
            ->selectRaw("COALESCE(NULLIF(products.main_image_url, ''), (SELECT images.url FROM product_images AS images
                WHERE images.product_id = products.id ORDER BY images.is_primary DESC, images.position, images.id LIMIT 1)) AS image")
            ->selectRaw('EXISTS (SELECT 1 FROM catalog_variants v WHERE v.product_model_id = products.product_model_id AND '
                .ProductOffer::purchasableSql('v').') AS purchasable')
            ->get()->groupBy('collection_id');
    }
}
