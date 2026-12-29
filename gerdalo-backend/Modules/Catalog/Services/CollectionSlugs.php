<?php

namespace Modules\Catalog\Services;

use App\Models\ContentTranslation;
use Modules\Catalog\Models\CatalogCollection;

/** The address of a designer collection is made from its name, unique under that designer (F-445). */
final class CollectionSlugs
{
    public static function free(CatalogCollection $collection, string $locale, string $name): string
    {
        $base = mb_substr(AdminTranslationService::normalizeSlug($name), 0, 200) ?: 'collection';
        $slug = $base;
        for ($number = 2; ContentTranslation::where('entity_type', 'collection')->where('locale', $locale)
            ->where('slug_scope', $collection->designer_id ?? 0)->where('slug', $slug)
            ->where('collection_id', '!=', $collection->id)->exists(); $number++) {
            $slug = "$base-$number";
        }

        return $slug;
    }
}
