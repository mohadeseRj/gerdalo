<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class CatalogVariantOptions
{
    public static function choices(string $kind): array
    {
        return DB::table('catalog_variant_options')->where('kind', $kind)->orderBy('position')
            ->get(['key', 'label_fa', 'label_en', 'swatch'])
            ->map(fn (object $row) => [
                'key' => $row->key, 'labels' => ['fa' => $row->label_fa, 'en' => $row->label_en],
                'swatch' => $row->swatch,
            ])->all();
    }

    public function prepare(array $data, array $existing, iterable $languages): array
    {
        $translations = $data['translations'];
        $codes = collect($languages)->pluck('code')->all();
        $changed = [];
        foreach (['color', 'size'] as $field) {
            $input = $field.'_key';
            $previous = [];
            $values = [];
            foreach ($codes as $code) {
                $previous[$code] = $existing[$code][$field] ?? null;
                $values[$code] = array_key_exists($field, $translations[$code])
                    ? $translations[$code][$field]
                    : $previous[$code];
            }
            if (! array_key_exists($input, $data) && $values === $previous) {
                foreach ($previous as $code => $label) {
                    $translations[$code][$field] = $label;
                }

                continue;
            }

            $choices = array_column(self::choices($field), null, 'key');
            if (array_key_exists($input, $data)) {
                $key = $data[$input];
                if ($key !== null && ! isset($choices[$key])) {
                    throw ValidationException::withMessages([$input => $this->message($field)]);
                }
            } else {
                $key = $this->legacySelection($field, array_filter($values, fn ($value) => $value !== null), $choices);
            }

            foreach ($codes as $code) {
                $translations[$code][$field] = $key === null ? null : ($choices[$key]['labels'][$code] ?? $choices[$key]['labels']['en']);
            }
            $changed[$field] = true;
        }

        return [$translations, $changed];
    }

    private function legacySelection(string $field, array $values, array $choices): ?string
    {
        if ($values === []) {
            return null;
        }

        $terms = array_map('mb_strtolower', $values);
        foreach ($choices as $key => $choice) {
            $accepted = $field === 'color'
                ? [...CatalogColorPalette::searchTerms('palette:'.$key), ...array_map('mb_strtolower', $choice['labels'])]
                : [$key];
            if (array_diff($terms, $accepted) === []) {
                return $key;
            }
        }

        throw ValidationException::withMessages([$field.'_key' => $this->message($field)]);
    }

    private function message(string $field): string
    {
        return $field === 'color' ? 'رنگ را از فهرست انتخاب کنید.' : 'سایز را از فهرست انتخاب کنید.';
    }
}
