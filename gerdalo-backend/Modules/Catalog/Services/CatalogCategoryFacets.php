<?php

namespace Modules\Catalog\Services;

use App\Models\Language;
use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\Category;

final class CatalogCategoryFacets
{
    public function __construct(
        private readonly CatalogFilterSettings $settings,
        private readonly CatalogCategoryFilters $categories,
        private readonly CatalogFilters $legacy,
        private readonly CatalogVariantFacets $variants,
        private readonly CatalogFilterOptionCounts $counts,
    ) {}

    public function listing(Builder $products, ContentLocale $locale, ?int $categoryId, array $values): array
    {
        $category = $categoryId === null ? null : Category::publicQuery($locale)->where('c.id', $categoryId)->value('ct.name');
        $definitions = $category !== null && $this->settings->activeRevision() !== null
            ? $this->categories->definitions($categoryId, includeOptionKeys: true)
            : [];
        $general = $this->legacy->present('products', $locale, CatalogFilters::GENERAL_SOURCES);
        $generalValues = array_intersect_key($values, array_column($general, null, 'key'));
        $selected = $this->selected($definitions, $values);

        $allCategories = clone $products;
        $this->legacy->apply($allCategories, 'products', $locale, $generalValues, CatalogFilters::GENERAL_SOURCES);
        $facets = [$this->categoryControl($allCategories, $locale, $category)];
        $base = clone $products;
        if ($categoryId !== null) {
            $base->where('ct.category_id', $categoryId);
            $allCategories->where('ct.category_id', $categoryId);
        }

        foreach ($general as $field) {
            $field['scope'] = 'general';
            if ($field['source'] === 'availability') {
                $field['selected_label'] = array_find($field['options'], fn (array $option) => $option['value'] === ($generalValues[$field['key']] ?? null))['label'] ?? null;
                $field['options'] = array_values(array_filter(array_map(function (array $option) use ($field, $base, $selected, $locale, $generalValues) {
                    $query = clone $base;
                    $this->legacy->apply($query, 'products', $locale, array_replace($generalValues, [$field['key'] => $option['value']]), CatalogFilters::GENERAL_SOURCES);
                    $this->apply($query, $locale, $selected);

                    return $option + ['count' => (int) $query->distinct()->count('products.id')];
                }, $field['options']), fn (array $option) => $option['count'] > 0));
                if ($field['options'] === [] && empty($generalValues[$field['key']])) {
                    continue;
                }
            }
            $facets[] = $field;
        }

        $defaultLocale = $definitions ? Language::defaultCode() : null;
        $ids = array_column($definitions, 'id');
        $palette = $ids ? DB::table('catalog_filter_palette')->whereIntegerInRaw('filter_id', $ids)->orderBy('position')
            ->get()->groupBy('filter_id') : collect();
        foreach ($definitions as $field) {
            $query = clone $allCategories;
            $others = array_filter($selected, fn (array $entry) => $entry['id'] !== $field['id']);
            $variantFilters = $this->apply($query, $locale, $others, ! $this->isVariant($field));
            $facet = $this->facet($query, $locale, $defaultLocale, $categoryId, $field, $variantFilters, $palette->get($field['id'], collect())->pluck('color_key')->all());
            if ($facet['options'] !== [] || isset($facet['range']) || isset($selected[$field['key']])) {
                $facets[] = $facet;
            }
        }

        $this->apply($allCategories, $locale, $selected);

        return [$allCategories, $facets];
    }

    private function categoryControl(Builder $query, ContentLocale $locale, ?string $selected): array
    {
        $options = (clone $query)->whereNotNull('ct.category_id')->reorder()
            ->select('ct.category_id', 'ct.name as label')->selectRaw('COUNT(DISTINCT products.id) AS product_count')
            ->groupBy('ct.category_id', 'ct.name', 'categories.position')->orderBy('categories.position')->orderBy('ct.category_id')->get()
            ->map(fn (object $row) => ['value' => (string) $row->category_id, 'label' => $row->label, 'count' => (int) $row->product_count])->all();

        return [
            'key' => 'category_id', 'source' => 'category_id', 'label' => $locale->locale === 'fa' ? 'دسته‌بندی' : 'Category',
            'scope' => 'general', 'control' => 'select', 'selected_label' => $selected, 'options' => $options,
        ];
    }

    private function selected(array $definitions, array $values): array
    {
        $selected = [];
        foreach ($definitions as $field) {
            $key = $field['key'];
            $value = $values[$key] ?? null;
            if ($value === null || $value === '' || $value === []) {
                continue;
            }
            $path = "filters.$key";
            if ($field['kind'] === 'numeric_range') {
                $range = is_string($value) && mb_strlen($value) <= 64 ? explode(':', $value) : [];
                $bounds = array_map(fn (string $bound) => $bound === '' ? null : CatalogFilterNumber::parse($bound), $range);
                if (count($range) !== 2 || ($range[0] !== '' && $bounds[0] === null) || ($range[1] !== '' && $bounds[1] === null)
                    || ($bounds[0] !== null && $bounds[1] !== null && CatalogFilterNumber::millionths($bounds[0]) > CatalogFilterNumber::millionths($bounds[1]))) {
                    throw ValidationException::withMessages([$path => 'Enter a valid minimum and maximum.']);
                }
                if ($bounds[0] !== null || $bounds[1] !== null) {
                    $selected[$key] = $field + ['values' => $bounds];
                }

                continue;
            }
            $items = (array) $value;
            if (! array_is_list($items) || count($items) > 100 || array_any($items, fn ($item) => ! is_string($item) || trim($item) === '' || mb_strlen($item) > 255)) {
                throw ValidationException::withMessages([$path => 'Choose valid filter options.']);
            }
            $keys = match ($field['kind']) {
                'boolean' => ['1', '0'],
                default => $this->isVariant($field) ? $items : array_column($field['options'], 'key'),
            };
            $selected[$key] = $field + ['values' => array_values(array_intersect($items, $keys))];
        }

        return $selected;
    }

    private function apply(Builder $products, ContentLocale $locale, array $selected, bool $includeVariants = true): array
    {
        $variantFilters = [];
        foreach ($selected as $field) {
            $values = $field['values'];
            if ($values === []) {
                $products->whereRaw('1 = 0');

                continue;
            }
            if ($this->isVariant($field)) {
                $variantFilters[] = $field;

                continue;
            }
            if ($field['kind'] === 'multi_select') {
                $ids = array_intersect_key(array_column($field['options'], 'id', 'key'), array_flip($values));
                $products->whereExists(DB::table('catalog_product_filter_options as chosen_option')->selectRaw('1')
                    ->whereColumn('chosen_option.product_id', 'products.id')->where('chosen_option.filter_id', $field['id'])
                    ->whereIntegerInRaw('chosen_option.option_id', array_values($ids)));

                continue;
            }
            $scalar = DB::table('catalog_product_filter_values as chosen_value')->selectRaw('1')
                ->whereColumn('chosen_value.product_id', 'products.id')->where('chosen_value.filter_id', $field['id']);
            if ($field['kind'] === 'boolean') {
                $scalar->whereIntegerInRaw('chosen_value.bool_value', $values);
            } else {
                [$min, $max] = $values;
                if ($min !== null) {
                    $scalar->where('chosen_value.number_value', '>=', $min);
                }
                if ($max !== null) {
                    $scalar->where('chosen_value.number_value', '<=', $max);
                }
            }
            $products->whereExists($scalar);
        }
        if ($includeVariants) {
            $this->variants->apply($products, $locale, $variantFilters);
        }

        return $variantFilters;
    }

    private function facet(Builder $query, ContentLocale $locale, ?string $default, int $categoryId, array $field, array $variantFilters, array $palette): array
    {
        $facet = [
            'key' => $field['key'], 'source' => $field['source'], 'scope' => 'category',
            'label' => $this->label($field['labels'], $locale, $default),
            'control' => match ($field['kind']) {
                'color' => 'swatches',
                'numeric_range' => 'range',
                default => 'checkboxes',
            },
            'options' => [],
        ];
        if ($this->isVariant($field)) {
            $facet['options'] = $this->variants->options($query, $locale, $variantFilters, $field['source'], $palette);
        } elseif ($field['kind'] === 'numeric_range') {
            $facet['range'] = $this->counts->range($query, $field['id']);
            $facet['unit'] = $field['unit_code'];
        } elseif ($field['kind'] === 'boolean') {
            $counts = $this->counts->boolean($query, $field['id']);
            foreach ([1 => ['fa' => 'بله', 'en' => 'Yes'], 0 => ['fa' => 'خیر', 'en' => 'No']] as $value => $labels) {
                if (isset($counts[$value])) {
                    $facet['options'][] = ['value' => (string) $value, 'label' => $this->label($labels, $locale, $default), 'count' => $counts[$value]];
                }
            }
        } else {
            $counts = $this->counts->forCategory($query, $categoryId, $field['id']);
            foreach ($field['options'] as $option) {
                $key = $option['key'];
                if (isset($counts[$key])) {
                    $facet['options'][] = ['value' => $key, 'label' => $this->label($option['labels'], $locale, $default), 'count' => $counts[$key]];
                }
            }
        }

        return $facet;
    }

    private function isVariant(array $field): bool
    {
        return in_array($field['source'], ['variant_color', 'variant_size'], true);
    }

    private function label(array $labels, ContentLocale $locale, ?string $default): string
    {
        return $labels[$locale->locale] ?? $labels[$default] ?? array_values(array_filter($labels))[0] ?? '';
    }
}
