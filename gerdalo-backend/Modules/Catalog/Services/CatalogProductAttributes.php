<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class CatalogProductAttributes
{
    public const RULES = [
        'attributes' => ['sometimes', 'array', 'list', 'max:100'],
        'attributes.*' => ['required', 'array:filter_id,value'],
        'attributes.*.filter_id' => ['required', 'integer', 'min:1', 'distinct'],
        'attributes.*.value' => ['present', 'nullable'],
    ];

    public function __construct(
        private readonly CatalogFilterSettings $settings,
        private readonly CatalogCategoryFilters $filters,
    ) {}

    public function fields(?int $categoryId): array
    {
        return $categoryId === null || $this->settings->activeRevision() === null ? [] : $this->manualFields($categoryId);
    }

    public function present(int $productId, ?int $categoryId): array
    {
        $fields = $this->fields($categoryId);
        $values = $this->values($productId, $fields);
        $result = [];
        foreach ($values as $filterId => $value) {
            $result[] = ['filter_id' => $filterId, 'value' => $value];
        }

        return $result;
    }

    private function manualFields(int $categoryId): array
    {
        return array_values(array_filter(
            $this->filters->definitions($categoryId),
            fn (array $filter) => $filter['source'] === 'manual' && in_array($filter['kind'], ['multi_select', 'numeric_range', 'boolean'], true),
        ));
    }

    // Product and category writes already run in a transaction.
    public function replace(int $productId, int $categoryId, array $entries): bool
    {
        if ($entries === []) {
            return false;
        }
        DB::table('catalog_categories')->where('id', $categoryId)->lockForUpdate()->first();
        abort_unless($this->settings->activeRevision(true), 409, 'Activate catalog filters before editing product attributes.');
        $fields = array_column($this->manualFields($categoryId), null, 'id');
        $current = $this->values($productId, $fields);
        $changed = false;
        foreach ($entries as $index => $entry) {
            $id = (int) $entry['filter_id'];
            $field = $fields[$id] ?? null;
            if ($field === null) {
                throw ValidationException::withMessages(["attributes.$index.filter_id" => 'The attribute does not belong to this product category.']);
            }
            $path = "attributes.$index.value";
            $value = $entry['value'];
            if ($field['kind'] === 'multi_select') {
                $options = array_map('intval', array_column($field['options'], 'id'));
                $selected = $this->selectedOptions($value, $options, $path);
                if ($selected === ($current[$id] ?? [])) {
                    continue;
                }
                DB::table('catalog_product_filter_options')->where('product_id', $productId)->where('filter_id', $id)
                    ->whereIntegerInRaw('option_id', $options)->whereIntegerNotInRaw('option_id', $selected)->delete();
                $positions = DB::table('catalog_product_filter_options')->where('filter_id', $id)
                    ->whereIntegerInRaw('option_id', $selected)->groupBy('option_id')->selectRaw('option_id, MAX(position) AS position')
                    ->pluck('position', 'option_id');
                DB::table('catalog_product_filter_options')->upsert(array_map(fn ($optionId) => [
                    'product_id' => $productId, 'filter_id' => $id, 'option_id' => $optionId,
                    'position' => $positions->get($optionId, -1) + 1,
                ], $selected), ['product_id', 'filter_id', 'option_id'], ['option_id']);
            } else {
                $value = $this->scalar($field['kind'], $value, $path);
                if ($value === ($current[$id] ?? null)) {
                    continue;
                }
                $key = ['product_id' => $productId, 'filter_id' => $id];
                if ($value === null) {
                    DB::table('catalog_product_filter_values')->where($key)->delete();
                } else {
                    DB::table('catalog_product_filter_values')->updateOrInsert($key, [
                        'number_value' => $field['kind'] === 'numeric_range' ? $value : null,
                        'bool_value' => $field['kind'] === 'boolean' ? $value : null,
                    ]);
                }
            }
            $changed = true;
        }

        return $changed;
    }

    private function selectedOptions(mixed $value, array $options, string $path): array
    {
        if ($value === null) {
            return [];
        }
        if (! is_array($value) || ! array_is_list($value) || count($value) > count($options)
            || array_any($value, fn ($id) => ! is_int($id) || ! in_array($id, $options, true))
            || count(array_unique($value)) !== count($value)) {
            throw ValidationException::withMessages([$path => 'Choose valid options for this attribute.']);
        }
        sort($value, SORT_NUMERIC);

        return $value;
    }

    private function scalar(string $kind, mixed $value, string $path): string|bool|null
    {
        if ($value === null || ($kind === 'numeric_range' && $value === '')) {
            return null;
        }
        if ($kind === 'boolean' && is_bool($value)) {
            return $value;
        }
        if ($kind === 'numeric_range' && (is_string($value) || is_int($value))) {
            $value = strtr(trim((string) $value), array_combine(
                preg_split('//u', '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫−', -1, PREG_SPLIT_NO_EMPTY),
                str_split('01234567890123456789.-'),
            ));
            if (preg_match('/\A-?[0-9]{1,12}(?:\.[0-9]{1,6})?\z/', $value)) {
                return $this->decimal($value);
            }
        }
        throw ValidationException::withMessages([$path => 'Enter a valid value for this attribute.']);
    }

    private function decimal(string $value): string
    {
        [$whole, $fraction] = array_pad(explode('.', $value, 2), 2, '');
        $negative = str_starts_with($whole, '-');
        $whole = ltrim($whole, '-0') ?: '0';
        $fraction = rtrim($fraction, '0');
        $sign = $negative && ($whole !== '0' || $fraction !== '') ? '-' : '';

        return $sign.$whole.($fraction === '' ? '' : '.'.$fraction);
    }

    private function values(int $productId, array $fields): array
    {
        if ($fields === []) {
            return [];
        }
        $ids = array_column($fields, 'id');
        $options = DB::table('catalog_product_filter_options as value')->join('catalog_filter_options as option', 'option.id', '=', 'value.option_id')
            ->where('value.product_id', $productId)->whereIntegerInRaw('value.filter_id', $ids)->whereNull('option.archived_at')
            ->orderBy('value.option_id')->get(['value.filter_id', 'value.option_id'])->groupBy('filter_id')
            ->map(fn ($rows) => $rows->pluck('option_id')->map(fn ($id) => (int) $id)->all())->all();
        $scalars = DB::table('catalog_product_filter_values')->where('product_id', $productId)->whereIntegerInRaw('filter_id', $ids)->get()
            ->mapWithKeys(fn ($row) => [$row->filter_id => $row->bool_value !== null
                ? (bool) $row->bool_value
                : $this->decimal(is_float($row->number_value) ? sprintf('%.6F', $row->number_value) : (string) $row->number_value)])->all();

        return $options + $scalars;
    }
}
