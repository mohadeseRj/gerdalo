<?php

namespace Modules\Catalog\Services;

use App\Models\Language;
use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Modules\Catalog\Models\Category;

final class CatalogFilters
{
    public const SECTIONS = ['products', 'collections', 'designer_collections', 'designer_tags'];

    public const SOURCES = ['category_id', 'type', 'color', 'size', 'model', 'availability', 'custom'];

    public const GENERAL_SOURCES = ['type', 'model', 'availability'];

    public const INPUT = [
        'filters' => ['sometimes', 'array', 'max:20'],
    ];

    public function __construct(private readonly CatalogFilterSettings $settings) {}

    public function present(string $section, ContentLocale $locale, ?array $sources = null): array
    {
        $definitions = $this->settings->forSection($section);
        if ($sources !== null) {
            $definitions = array_filter($definitions, fn (array $filter) => in_array($filter['source'], $sources, true));
        }
        $defaultLocale = isset(reset($definitions)['id']) ? Language::defaultCode() : 'en';
        $sources = array_column($definitions, 'source');
        $categories = in_array('category_id', $sources, true)
            ? Category::publicQuery($locale)->orderBy('c.id')->get(['c.id', 'ct.name'])
                ->map(fn (object $row) => ['value' => (string) $row->id, 'label' => $row->name])->all()
            : [];
        $automatic = array_filter($definitions, fn (array $filter) => $filter['source'] === 'color' && ! isset($filter['color_keys']));
        $colors = $automatic ? $this->colors($locale) : [];

        return array_values(array_map(fn (array $filter) => [
            'key' => $filter['key'],
            'source' => $filter['source'],
            'label' => $this->label($filter['labels'], $locale, $defaultLocale),
            'control' => match ($filter['source']) {
                'color' => 'swatches',
                'category_id', 'availability', 'custom' => 'select',
                default => 'text',
            },
            'options' => match ($filter['source']) {
                'category_id' => $categories,
                'color' => CatalogColorPalette::options($filter['color_keys'] ?? null, $colors, $locale),
                'availability' => [
                    ['value' => 'in_stock', 'label' => $this->label(['fa' => 'موجود', 'en' => 'In stock'], $locale)],
                    ['value' => 'out_of_stock', 'label' => $this->label(['fa' => 'ناموجود', 'en' => 'Out of stock'], $locale)],
                ],
                'custom' => array_map(fn (array $option) => [
                    'value' => $option['key'],
                    'label' => $this->label($option['labels'], $locale, $defaultLocale),
                ], $filter['options']),
                default => [],
            },
        ], $definitions));
    }

    private function colors(ContentLocale $locale): array
    {
        $query = ProductOffer::visibleIn($locale)
            ->join('catalog_variants as palette_variant', 'palette_variant.product_model_id', '=', 'products.product_model_id')
            ->where('palette_variant.is_active', true)
            ->where('palette_variant.selection_enabled', true);
        $locale->join($query, 'variant', 'palette_variant.id', 'palette_label');
        (new ContentLocale('en'))->join($query, 'variant', 'palette_variant.id', 'palette_swatch');

        return $query->whereRaw("TRIM(palette_label.color) <> ''")
            ->selectRaw("TRIM(palette_label.color) AS label, MIN(NULLIF(TRIM(palette_swatch.color), '')) AS swatch")
            ->groupByRaw('TRIM(palette_label.color)')->orderBy('label')->get()
            ->mapWithKeys(fn (object $row) => [mb_strtolower($row->label) => [
                'value' => $row->label,
                'label' => $row->label,
                'swatch' => $row->swatch ?? $row->label,
            ]])->all();
    }

    private function label(array $labels, ContentLocale $locale, ?string $default = 'en'): string
    {
        return $labels[$locale->locale] ?? $labels[$default] ?? array_values(array_filter($labels, fn ($label) => $label !== null))[0] ?? '';
    }

    public function apply(Builder $products, string $section, ContentLocale $locale, array $values, ?array $sources = null): void
    {
        if ($values === []) {
            return;
        }

        $definitions = array_column($this->settings->forSection($section), null, 'key');
        if ($sources !== null) {
            $definitions = array_filter($definitions, fn (array $filter) => in_array($filter['source'], $sources, true));
            $values = array_intersect_key($values, $definitions);
        }
        Validator::make(['filters' => $values], [
            'filters.*' => Rule::forEach(function ($value, string $attribute) use ($definitions) {
                $key = substr($attribute, strlen('filters.'));

                return is_array($value) && ($definitions[$key]['source'] ?? null) === 'color'
                    ? ['list']
                    : ['nullable', 'string', 'max:255'];
            }),
            'filters.*.*' => ['required', 'string', 'max:255'],
        ])->validate();

        $variantValues = [];
        foreach ($definitions as $key => $filter) {
            $value = $values[$key] ?? '';
            if ($value === '' || $value === []) {
                continue;
            }

            $source = $filter['source'];
            match ($source) {
                'category_id' => $products->where('ct.category_id', filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) ?: 0),
                'type' => $products->where('models.product_type', $value),
                'availability' => $this->applyAvailability($products, $value),
                'custom' => $this->applyCustom($products, $filter, $value),
                default => $variantValues[$source][] = $value,
            };
        }

        if ($variantValues !== []) {
            $variants = DB::table('catalog_variants as facet_variant')->selectRaw('1')
                ->whereColumn('facet_variant.product_model_id', 'models.id')
                ->where('facet_variant.is_active', true)->where('facet_variant.selection_enabled', true);
            $locale->join($variants, 'variant', 'facet_variant.id', 'facet_translation');
            $colors = array_map($this->colorTerms(...), $variantValues['color'] ?? []);
            unset($variantValues['color']);

            $colorColumns = ['facet_translation.color'];
            if (array_filter(array_column($colors, 'palette'))) {
                foreach (array_diff(['fa', 'en'], [$locale->locale]) as $code) {
                    (new ContentLocale($code))->join($variants, 'variant', 'facet_variant.id', "facet_color_$code");
                    $colorColumns[] = "facet_color_$code.color";
                }
            }

            foreach ($variantValues as $source => $values) {
                foreach ($values as $value) {
                    $variants->where("facet_translation.$source", $value);
                }
            }
            foreach ($colors as $terms) {
                $variants->where(function (Builder $matches) use ($terms, $colorColumns) {
                    if ($terms['exact']) {
                        $matches->whereIn(DB::raw('TRIM(facet_translation.color)'), $terms['exact']);
                    }
                    if ($terms['palette']) {
                        foreach ($colorColumns as $column) {
                            $matches->orWhereIn(DB::raw("LOWER(TRIM($column))"), $terms['palette']);
                        }
                    }
                });
            }
            $products->whereExists($variants);
        }
    }

    private function colorTerms(string|array $value): array
    {
        $exact = [];
        $palette = [];
        foreach ((array) $value as $color) {
            $terms = CatalogColorPalette::searchTerms($color);
            if ($terms) {
                array_push($palette, ...$terms);
            } else {
                $exact[] = $color;
            }
        }

        return ['exact' => array_unique($exact), 'palette' => array_unique($palette)];
    }

    private function applyCustom(Builder $products, array $filter, string $value): void
    {
        $option = array_find($filter['options'], fn (array $item) => $item['key'] === $value);
        if ($option === null) {
            return;
        }
        if (! isset($filter['id'])) {
            $products->whereIntegerInRaw('products.id', $option['product_ids']);

            return;
        }
        $products->whereExists(DB::table('catalog_product_filter_options as selected_option')->selectRaw('1')
            ->whereColumn('selected_option.product_id', 'products.id')
            ->where('selected_option.filter_id', $filter['id'])->where('selected_option.option_id', $option['id']));
    }

    private function applyAvailability(Builder $products, string $value): void
    {
        if ($value === 'in_stock' || $value === 'out_of_stock') {
            $products->whereRaw(($value === 'out_of_stock' ? 'NOT ' : '').'EXISTS (
                SELECT 1 FROM catalog_variants AS available_variant
                WHERE available_variant.product_model_id = models.id AND '.ProductOffer::purchasableSql('available_variant').'
            )');
        }
    }
}
