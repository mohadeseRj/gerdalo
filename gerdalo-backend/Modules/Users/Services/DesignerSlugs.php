<?php

namespace Modules\Users\Services;

use App\Services\ContentLocale;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\AdminTranslationService;

final class DesignerSlugs
{
    public static function fromName(string $name, int $designer): string
    {
        return (mb_substr(AdminTranslationService::normalizeSlug($name), 0, 180) ?: 'designer').'-'.$designer;
    }

    /** The address to save: a new artist name moves an automatic address along with it. */
    public static function next(int $designer, ?string $current, ?string $chosen, ?string $name): ?string
    {
        // An address the admin typed, now or earlier, stays as typed.
        if (blank($name) || blank($current) || $chosen !== $current || !str_ends_with($current, "-$designer")) {
            return $chosen;
        }

        return self::fromName($name, $designer);
    }

    public static function remember(int $designer, string $locale, ?string $old, ?string $new): void
    {
        if (blank($old) || $old === $new) return;
        DB::table('designer_slug_history')->insertOrIgnore([
            'user_id' => $designer, 'locale' => $locale, 'slug' => $old, 'created_at' => now(),
        ]);
    }

    /** The designer behind a current or an earlier address of any language. */
    public static function owner(string $slug): ?int
    {
        $live = DB::table('content_translations')->whereNotNull('designer_id')->where('slug', $slug);
        ContentLocale::constrainPublished($live, 'content_translations');
        $id = $live->value('designer_id')
            ?? DB::table('designer_slug_history')->where('slug', $slug)->orderByDesc('id')->value('user_id');

        return $id === null ? null : (int) $id;
    }
}
