<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\ProductModel;

/** Design packs a buyer adds to a raw product: the third way of having it designed (F-278, F-401). */
final class DesignPacks
{
    /** The raw model of a pack line; packs go with published raw products only. */
    public static function offers(ProductModel $model): bool
    {
        return $model->raw_status === 'published' && $model->price_ready && !$model->studio_generated;
    }

    /** @return list<object> active packs allowed for this model, in the order of the panel */
    public static function forModel(ProductModel $model): array
    {
        $categories = self::lineage($model->category_id);

        return DB::table('design_packs')->where('is_active', true)->orderBy('position')->orderBy('id')->get()
            ->filter(fn ($pack) => in_array($model->id, json_decode($pack->models, true), true)
                || array_intersect($categories, json_decode($pack->categories, true)))
            ->values()->all();
    }

    /** The pack, when it can still be bought with this model. */
    public static function find(int $pack, ProductModel $model): ?object
    {
        if (!self::offers($model)) return null;

        return collect(self::forModel($model))->firstWhere('id', $pack);
    }

    public static function rush(): ?int
    {
        $value = DB::table('design_pack_settings')->where('id', 1)->value('rush_toman');

        return $value === null ? null : (int) $value;
    }

    public static function present(object $pack, string $locale): array
    {
        return [
            'id' => (int) $pack->id,
            'name' => $locale === 'en' ? $pack->name_en : $pack->name_fa,
            'description' => $locale === 'en' ? $pack->description_en : $pack->description_fa,
            'price' => (int) $pack->price_toman,
        ];
    }

    /** @return list<int> the category and everything above it */
    private static function lineage(?int $category): array
    {
        $parents = DB::table('catalog_categories')->pluck('parent_id', 'id');
        $result = [];
        while ($category && !in_array($category, $result, true)) {
            $result[] = $category;
            $category = $parents[$category] ?? null;
        }

        return $result;
    }
}
