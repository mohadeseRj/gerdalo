<?php

namespace App\Services;

use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ContentLocale
{
    public function __construct(public readonly string $locale) {}

    public static function fromRequest(Request $request): self
    {
        $languages = DB::table('languages')->crossJoin('language_settings')->where('languages.is_active', true)
            ->select('languages.code', 'language_settings.default_code')->get();
        $default = $languages->first()?->default_code;
        abort_unless($default, 503);

        $locale = $request->query->has('locale') ? $request->query('locale') : $default;
        abort_unless(is_string($locale) && $languages->contains('code', $locale), 404);

        return new self($locale);
    }

    public static function constrainPublished(Builder $query, string $alias): void
    {
        $query->where("$alias.status", 'published');
        self::allowUnscheduledOrDue($query, "$alias.published_at");
    }

    public static function allowUnscheduledOrDue(Builder $query, string $column): void
    {
        $query->where(fn (Builder $dates) => $dates->whereNull($column)->orWhere($column, '<=', now()));
    }

    public static function constrainActiveDesigner(Builder $query, string $alias): void
    {
        $query->where("$alias.type", \Modules\Users\Models\User::TYPE_DESIGNER)
            ->where("$alias.designer_status", \Modules\Users\Support\DesignerAccess::APPROVED)
            ->where("$alias.is_active", true)->whereNull("$alias.deleted_at");
    }

    public function join(Builder $query, string $type, string $owner, string $alias): void
    {
        $query->leftJoin("content_translations as $alias", function (JoinClause $join) use ($type, $owner, $alias) {
            $join->on("$alias.${type}_id", '=', $owner)->where("$alias.locale", $this->locale);
            self::constrainPublished($join, $alias);
        });
    }

    // Call after applying the owner's own public visibility rules.
    public function availableLocales(string $type, int $id): array
    {
        return self::publishedTranslations($type, $id)->pluck('translation.locale')->all();
    }

    public static function publishedTranslations(string $type, int $id): Builder
    {
        $query = DB::table('content_translations as translation')
            ->join('languages', 'languages.code', '=', 'translation.locale')
            ->where("translation.${type}_id", $id)->where('languages.is_active', true);
        self::constrainPublished($query, 'translation');

        return $query->orderBy('languages.position')->orderBy('languages.code');
    }

    public function present(object $row): object
    {
        foreach (['description', 'alt'] as $field) {
            if (isset($row->$field) && trim($row->$field) !== '') {
                continue;
            }

            unset($row->$field);
        }

        $row->locale = $this->locale;

        return $row;
    }
}
