<?php

namespace Modules\Catalog\Services;

use App\Services\CatalogNameSearch;
use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Modules\Users\Services\PublicDesignerProfile;

final class ProductSearch
{
    public static function text(string $field): string
    {
        return "CASE WHEN pt.id IS NULL THEN fallback.$field ELSE pt.$field END";
    }

    /** The caller supplies the public product, category and artist joins. */
    public static function apply(Builder $query, ContentLocale $locale, string $term): void
    {
        CollectionShelf::constrainSellers($query);
        $query->where(fn (Builder $q) => $q->whereNull('models.category_id')->orWhereNotNull('categories.id'));
        $query->where(function (Builder $matches) use ($term, $locale) {
            CatalogNameSearch::search($matches, $term, self::text('name'), self::text('title'), 'ct.name', PublicDesignerProfile::name('artist'));
            $matches->orWhereExists(function (Builder $design) use ($term, $locale) {
                $design->selectRaw('1')->from('studio_work_products as swp')
                    ->whereColumn('swp.product_id', 'products.id')->where('swp.stopped', false);
                $name = "NULLIF(JSON_UNQUOTE(JSON_EXTRACT(swp.snapshot, '$.name')), '')";
                if ($design->getConnection()->getDriverName() === 'sqlite') {
                    $name = "NULLIF(json_extract(swp.snapshot, '$.name'), '')";
                }
                if ($locale->locale === 'en') {
                    $english = str_replace('$.name', '$.english', $name);
                    $name = "COALESCE($english, $name)";
                }
                CatalogNameSearch::search($design, $term, $name);
            });

            foreach (['tag', 'collection'] as $type) {
                $entries = PublicTaxonomy::query($type, $locale)
                    ->join("catalog_{$type}_product as member", "member.{$type}_id", 'entries.id')
                    ->whereColumn('member.product_id', 'products.id')
                    ->where(fn (Builder $owner) => $owner->whereNull('entries.designer_id')
                        ->orWhereColumn('entries.designer_id', 'products.designer_id'));
                if ($type === 'collection') {
                    $entries->whereIn('entries.id', CollectionShelf::purchasableIds($locale));
                }
                CatalogNameSearch::search($entries, $term, $type === 'tag' ? 'et.name' : PublicTaxonomy::localized('name'));
                $matches->orWhereExists($entries);
            }
        });
        CatalogNameSearch::rank($query, $term, self::text('name'));
    }
}
