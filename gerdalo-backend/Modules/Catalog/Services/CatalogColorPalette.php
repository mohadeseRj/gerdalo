<?php

namespace Modules\Catalog\Services;

use App\Services\ContentLocale;

final class CatalogColorPalette
{
    private const COLORS = [
        'white' => ['سفید', 'White', '#ffffff', '#fff'],
        'black' => ['مشکی', 'Black', '#18181b', 'سیاه', '#000000', '#000'],
        'gray' => ['خاکستری', 'Gray', '#808080', 'طوسی', 'خاکستري', 'grey'],
        'red' => ['قرمز', 'Red', '#dc2626', 'سرخ', '#ff0000', '#f00'],
        'orange' => ['نارنجی', 'Orange', '#f97316', '#ffa500'],
        'yellow' => ['زرد', 'Yellow', '#facc15', '#ffff00', '#ff0'],
        'green' => ['سبز', 'Green', '#16a34a', '#008000', '#00ff00', '#0f0'],
        'teal' => ['فیروزه‌ای', 'Turquoise', '#2dd4bf', 'فیروزه ای', 'teal', '#40e0d0', '#008080'],
        'blue' => ['آبی', 'Blue', '#2563eb', '#0000ff', '#00f'],
        'navy' => ['سرمه‌ای', 'Navy', '#172554', 'سرمه ای', 'navy blue', '#000080'],
        'purple' => ['بنفش', 'Purple', '#9333ea', '#800080'],
        'pink' => ['صورتی', 'Pink', '#ec4899', '#ffc0cb'],
        'brown' => ['قهوه‌ای', 'Brown', '#92400e', 'قهوه ای', '#a52a2a'],
        'beige' => ['بژ', 'Beige', '#d6c3a3', '#f5f5dc'],
        'cream' => ['کرم', 'Cream', '#fff4d6', '#fffdd0'],
    ];

    private const PREFIX = 'palette:';

    public static function keys(): array
    {
        return array_keys(self::COLORS);
    }

    public static function choices(): array
    {
        $choices = [];
        foreach (self::COLORS as $key => [$fa, $en, $swatch]) {
            $choices[] = ['key' => $key, 'labels' => ['fa' => $fa, 'en' => $en], 'swatch' => $swatch];
        }

        return $choices;
    }

    public static function options(?array $keys, array $catalog, ContentLocale $locale): array
    {
        $options = [];
        $choices = array_column(CatalogVariantOptions::choices('color'), null, 'key');
        foreach ($keys ?? array_keys($choices) as $key) {
            if (! isset($choices[$key])) {
                continue;
            }
            ['labels' => $labels, 'swatch' => $swatch] = $choices[$key];
            $label = $labels[$locale->locale] ?? $labels['en'];
            $existing = mb_strtolower($label);
            if ($keys === null && isset($catalog[$existing])) {
                $swatch = $catalog[$existing]['swatch'];
                unset($catalog[$existing]);
            }
            $options[] = ['value' => self::PREFIX.$key, 'label' => $label, 'swatch' => $swatch];
        }

        return $keys === null ? [...$options, ...array_values($catalog)] : $options;
    }

    public static function searchTerms(string $value): array
    {
        if (! str_starts_with($value, self::PREFIX)) {
            return [];
        }

        $key = substr($value, strlen(self::PREFIX));

        return isset(self::COLORS[$key]) ? array_map('mb_strtolower', [$key, ...self::COLORS[$key]]) : [];
    }
}
