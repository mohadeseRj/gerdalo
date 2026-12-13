<?php

namespace Modules\Catalog\Services;

use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\CatalogTaxonomy;

final class PublicTaxonomy
{
    public static function query(string $type, ContentLocale $locale): Builder
    {
        $table = CatalogTaxonomy::forType($type)->getTable();
        $query = DB::table("$table as entries")->whereNull('entries.deleted_at')
            ->where('entries.is_active', true)->where('entries.is_blocked', false)
            ->leftJoin('users as designer', function (JoinClause $join) {
                $join->on('designer.id', 'entries.designer_id');
                ContentLocale::constrainActiveDesigner($join, 'designer');
            })
            ->select('entries.id', 'entries.designer_id', 'entries.updated_at', 'et.name', 'et.slug', 'dt.slug as designer_slug', 'dt.name as designer_name')
            ->selectRaw('CASE WHEN entries.designer_id IS NULL THEN 1 ELSE 0 END AS is_indexable');
        $locale->join($query, $type, 'entries.id', 'et');
        $locale->join($query, 'designer', 'designer.id', 'dt');

        return $query->whereNotNull('et.slug')->whereNotNull('et.name')
            ->where(fn (Builder $owner) => $owner->whereNull('entries.designer_id')->orWhereNotNull('dt.slug'));
    }

    public static function localizations(string $type, object $entry): array
    {
        $query = ContentLocale::publishedTranslations($type, $entry->id)
            ->whereNotNull('translation.name')->whereNotNull('translation.slug')
            ->select('translation.locale', 'translation.slug');
        if ($entry->designer_id !== null) {
            $query->join('content_translations as owner_translation', function (JoinClause $join) use ($entry) {
                $join->on('owner_translation.locale', 'translation.locale')
                    ->where('owner_translation.designer_id', $entry->designer_id);
                ContentLocale::constrainPublished($join, 'owner_translation');
            })->whereNotNull('owner_translation.slug')->addSelect('owner_translation.slug as designer_slug');
        }

        return $query->get()->mapWithKeys(fn (object $row) => [$row->locale => self::path($type, $row)])->all();
    }

    public static function links(string $type, ContentLocale $locale, ?int $productId = null, ?int $designerId = null): Collection
    {
        $query = self::query($type, $locale);
        if ($productId !== null) {
            $query->join("catalog_{$type}_product as membership", "membership.{$type}_id", 'entries.id')
                ->where('membership.product_id', $productId)
                ->join('products as member', 'member.id', 'membership.product_id')
                ->where(fn (Builder $owner) => $owner->whereNull('entries.designer_id')->orWhereColumn('entries.designer_id', 'member.designer_id'));
        }
        if ($designerId !== null) {
            $query->where('entries.designer_id', $designerId);
        }
        if ($type === 'collection') {
            $query->orderBy('entries.position');
        }

        return $query->orderBy('entries.id')->get()->map(fn (object $row) => [
            'name' => $row->name,
            'path' => self::path($type, $row),
        ]);
    }

    public static function path(string $type, object $row): string
    {
        $prefix = isset($row->designer_slug) ? '/designers/'.rawurlencode($row->designer_slug) : '';

        return "$prefix/{$type}s/".rawurlencode($row->slug);
    }
}
