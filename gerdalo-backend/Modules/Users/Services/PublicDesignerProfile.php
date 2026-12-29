<?php

namespace Modules\Users\Services;

use App\Models\Language;
use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

/**
 * Who has a public page: an approved designer on an active account (F-429, F-442).
 * The artist name and address fall back to the default language; the biography does not.
 */
final class PublicDesignerProfile
{
    public const SPECIALTIES = ['typography', 'illustration', 'logo', 'character', 'pattern', 'calligraphy', 'other'];

    public static function query(ContentLocale $locale): Builder
    {
        $query = DB::table('users')->whereIn('users.type', [User::TYPE_CUSTOMER, User::TYPE_DESIGNER])->whereNull('users.deleted_at')
            ->where('users.designer_status', DesignerAccess::APPROVED)->where('users.is_active', true);
        self::translate($query, $locale, 'users.id');

        return $query->whereRaw(self::name().' IS NOT NULL')->whereRaw(self::slug().' IS NOT NULL');
    }

    /** Joins the artist translation of the requested and of the default language. */
    public static function translate(Builder $query, ContentLocale $locale, string $owner, string $alias = 'dt'): void
    {
        $locale->join($query, 'designer', $owner, $alias);
        (new ContentLocale(Language::defaultCode()))->join($query, 'designer', $owner, $alias.'_base');
    }

    public static function name(string $alias = 'dt'): string
    {
        return "COALESCE(NULLIF(TRIM($alias.name), ''), NULLIF(TRIM({$alias}_base.name), ''))";
    }

    public static function slug(string $alias = 'dt'): string
    {
        return "COALESCE(NULLIF(TRIM($alias.slug), ''), NULLIF(TRIM({$alias}_base.slug), ''))";
    }
}
