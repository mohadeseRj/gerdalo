<?php

namespace Modules\Catalog\Services;

use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Users\Services\PublicDesignerProfile;

final class PublicTaxonomy
{
    public static function query(string $type, ContentLocale $locale): Builder
    {
        if ($type === 'collection') return self::collections($locale);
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

    /**
     * Collections: a designer's needs approval and shows the default language name where it has none (F-454);
     * a Gerdalo one needs the requested language and follows its schedule (F-451).
     */
    private static function collections(ContentLocale $locale): Builder
    {
        $query = DB::table('catalog_collections as entries')->whereNull('entries.deleted_at')
            ->where('entries.is_active', true)->where('entries.is_blocked', false)
            ->leftJoin('users as designer', function (JoinClause $join) {
                $join->on('designer.id', 'entries.designer_id');
                ContentLocale::constrainActiveDesigner($join, 'designer');
            });
        $locale->join($query, 'collection', 'entries.id', 'et');
        self::defaultText($query, 'collection', 'entries.id', 'et_base');
        $locale->join($query, 'designer', 'designer.id', 'dt');
        self::defaultText($query, 'designer', 'designer.id', 'dt_base');
        $name = self::localized('name');
        $slug = self::localized('slug');

        return $query->select('entries.id', 'entries.designer_id', 'entries.updated_at')
            ->selectRaw("$name AS name")->selectRaw("$slug AS slug")
            ->selectRaw(PublicDesignerProfile::slug('dt').' AS designer_slug')
            ->selectRaw(PublicDesignerProfile::name('dt').' AS designer_name')
            ->selectRaw('CASE WHEN entries.designer_id IS NULL THEN 1 ELSE 0 END AS is_indexable')
            ->whereRaw("$name IS NOT NULL")->whereRaw("$slug IS NOT NULL")
            ->where(fn (Builder $owner) => $owner->whereNull('entries.designer_id')->orWhere(fn (Builder $approved) => $approved
                ->whereNotNull('entries.published_at')->whereRaw(PublicDesignerProfile::slug('dt').' IS NOT NULL')))
            ->where(fn (Builder $from) => $from->whereNull('entries.starts_at')->orWhere('entries.starts_at', '<=', now()))
            ->where(fn (Builder $to) => $to->whereNull('entries.ends_at')->orWhere('entries.ends_at', '>', now()));
    }

    /** The default language translation, without a separate query to find that language. */
    private static function defaultText(Builder $query, string $type, string $owner, string $alias): void
    {
        $query->leftJoin("content_translations as $alias", function (JoinClause $join) use ($type, $owner, $alias) {
            $join->on("$alias.{$type}_id", '=', $owner)
                ->whereIn("$alias.locale", fn (Builder $settings) => $settings->select('default_code')->from('language_settings'));
            ContentLocale::constrainPublished($join, $alias);
        });
    }

    public static function localized(string $column): string
    {
        return "CASE WHEN entries.designer_id IS NULL THEN et.$column ELSE COALESCE(NULLIF(et.$column, ''), NULLIF(et_base.$column, '')) END";
    }

    public static function localizations(string $type, object $entry): array
    {
        if ($type === 'collection') {
            return DB::table('languages')->where('is_active', true)->orderBy('position')->orderBy('code')->pluck('code')
                ->mapWithKeys(function (string $code) use ($entry) {
                    $row = self::collections(new ContentLocale($code))->where('entries.id', $entry->id)->first();

                    return $row ? [$code => self::path('collection', $row)] : [];
                })->all();
        }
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

    public static function links(string $type, ContentLocale $locale, int|array|null $productId = null, ?int $designerId = null): Collection
    {
        $query = self::query($type, $locale);
        if ($productId !== null) {
            $query->join("catalog_{$type}_product as membership", "membership.{$type}_id", 'entries.id')
                ->whereIn('membership.product_id', (array) $productId)
                ->join('products as member', 'member.id', 'membership.product_id')
                ->where(fn (Builder $owner) => $owner->whereNull('entries.designer_id')->orWhereColumn('entries.designer_id', 'member.designer_id'));
        }
        if ($designerId !== null) {
            $query->where('entries.designer_id', $designerId);
        }
        if ($type === 'collection') {
            $query->orderBy('entries.position');
        }

        return $query->orderBy('entries.id')->get()->unique('id')->values()->map(fn (object $row) => [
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
