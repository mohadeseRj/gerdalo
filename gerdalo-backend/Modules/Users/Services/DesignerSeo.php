<?php

namespace Modules\Users\Services;

use Illuminate\Support\Facades\DB;

/** Search and share texts of a designer page: automatic unless the admin wrote them (F-443). */
final class DesignerSeo
{
    public static function overrides(int $designer): array
    {
        return DB::table('designer_seo')->where('user_id', $designer)->get(['locale', 'title', 'description', 'image'])
            ->keyBy('locale')->map(fn ($row) => ['title' => $row->title, 'description' => $row->description, 'image' => $row->image])
            ->all();
    }

    public static function save(int $designer, array $rows): void
    {
        foreach ($rows as $locale => $row) {
            $values = ['title' => null, 'description' => null, 'image' => null];
            foreach ($values as $key => $_) $values[$key] = filled($row[$key] ?? null) ? trim($row[$key]) : null;
            $where = ['user_id' => $designer, 'locale' => $locale];
            // One statement, so two saves at once cannot both try to insert.
            if (array_filter($values)) DB::table('designer_seo')->upsert([$where + $values], ['user_id', 'locale'], array_keys($values));
            else DB::table('designer_seo')->where($where)->delete();
        }
    }
}
