<?php

namespace Modules\Catalog\Services;

use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

final class CatalogVariantFacets
{
    public function apply(Builder $products, ContentLocale $locale, array $constraints): void
    {
        if ($constraints !== []) {
            $products->whereExists(
                $this->matching($locale, $constraints)->selectRaw('1')->whereColumn('product_model_id', 'models.id'),
            );
        }
    }

    public function options(Builder $products, ContentLocale $locale, array $constraints, string $source, array $paletteKeys): array
    {
        $color = $source === 'variant_color';
        $field = $color ? 'color' : 'size';
        $variants = $this->matching($locale, $constraints, $color);
        $eligible = (clone $products)->select('products.id', 'models.id as product_model_id')->reorder();
        $rows = DB::query()->fromSub($eligible, 'eligible')
            ->joinSub($variants, 'variants', 'variants.product_model_id', '=', 'eligible.product_model_id')
            ->whereNotNull("variants.{$field}_key")
            ->selectRaw("variants.{$field}_key AS option_key, MIN(variants.{$field}_label) AS label, MIN(variants.swatch) AS swatch, COUNT(DISTINCT eligible.id) AS product_count")
            ->groupBy("variants.{$field}_key")->orderBy('label')->get();

        if (! $color) {
            $sizes = array_column(CatalogVariantOptions::choices('size'), 'labels', 'key');

            return $rows->map(fn (object $row) => [
                'value' => $row->option_key,
                'label' => $sizes[$row->option_key][$locale->locale] ?? $sizes[$row->option_key]['en'] ?? $row->label,
                'count' => (int) $row->product_count,
            ])->all();
        }

        $byKey = $rows->keyBy('option_key');
        $basic = CatalogColorPalette::options($paletteKeys ?: null, [], $locale);
        $options = [];
        foreach ($basic as $option) {
            $row = $byKey->pull($option['value']);
            if ($row !== null) {
                if (preg_match('/\A#(?:[\da-f]{3}|[\da-f]{6})\z/i', (string) $row->swatch)) {
                    $option['swatch'] = $row->swatch;
                }
                $options[] = $option + ['count' => (int) $row->product_count];
            }
        }
        if ($paletteKeys === []) {
            foreach ($byKey as $row) {
                $options[] = ['value' => $row->option_key, 'label' => $row->label, 'swatch' => $row->swatch, 'count' => (int) $row->product_count];
            }
        }

        return $options;
    }

    private function matching(ContentLocale $locale, array $constraints, bool $includeColor = false): Builder
    {
        $includeColor = $includeColor || in_array('variant_color', array_column($constraints, 'source'), true);
        $variants = DB::table('catalog_variants as facet_variant')->where('facet_variant.is_active', true)
            ->where('facet_variant.selection_enabled', true)->select('facet_variant.product_model_id');
        $codes = array_values(array_unique(['fa', 'en', $locale->locale]));
        foreach ($codes as $index => $code) {
            (new ContentLocale($code))->join($variants, 'variant', 'facet_variant.id', "facet_locale_$index");
        }
        $requested = 'facet_locale_'.array_search($locale->locale, $codes, true);
        $size = $this->coalesce(['facet_variant.size', 'facet_locale_0.size', 'facet_locale_1.size', "$requested.size"]);
        $sizeLabel = $this->coalesce(["$requested.size", 'facet_variant.size', 'facet_locale_0.size', 'facet_locale_1.size']);
        $variants->selectRaw("LOWER($size) AS size_key, $sizeLabel AS size_label");

        if ($includeColor) {
            $colorColumns = ['facet_variant.color', 'facet_locale_0.color', 'facet_locale_1.color'];
            $color = $this->coalesce([...$colorColumns, "$requested.color"]);
            $colorLabel = $this->coalesce(["$requested.color", ...$colorColumns]);
            $sample = $this->coalesce(['facet_locale_1.color', 'facet_variant.color', "$requested.color"]);
            $cases = [];
            $bindings = [];
            foreach (CatalogColorPalette::keys() as $key) {
                $terms = CatalogColorPalette::searchTerms('palette:'.$key);
                $slots = implode(', ', array_fill(0, count($terms), '?'));
                $matches = array_map(fn (string $column) => "LOWER(TRIM($column)) IN ($slots)", $colorColumns);
                $cases[] = 'WHEN '.implode(' OR ', $matches).' THEN ?';
                $bindings = [...$bindings, ...$terms, ...$terms, ...$terms, 'palette:'.$key];
            }
            $variants->selectRaw('CASE '.implode(' ', $cases)." ELSE LOWER($color) END AS color_key, $colorLabel AS color_label, $sample AS swatch", $bindings);
        } else {
            $variants->selectRaw('NULL AS swatch');
        }

        $query = DB::query()->fromSub($variants, 'facet_values');
        foreach ($constraints as $filter) {
            $query->whereIn($filter['source'] === 'variant_color' ? 'color_key' : 'size_key', $filter['values']);
        }

        return $query;
    }

    private function coalesce(array $columns): string
    {
        $fields = array_map(fn (string $column) => "NULLIF(TRIM($column), '')", $columns);

        return 'COALESCE('.implode(', ', $fields).')';
    }
}
