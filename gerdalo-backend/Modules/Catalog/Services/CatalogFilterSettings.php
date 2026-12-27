<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;

final class CatalogFilterSettings
{
    public const SOURCE_TYPES = [
        'custom' => ['multi_select', 'manual'],
        'color' => ['color', 'variant_color'],
        'size' => ['multi_select', 'variant_size'],
        'model' => ['multi_select', 'variant_model'],
        'availability' => ['boolean', 'availability'],
        'category_id' => ['multi_select', 'category_navigation'],
        'type' => ['multi_select', 'type_navigation'],
    ];

    public function activeRevision(bool $lock = false): ?object
    {
        // The revision table predates the cutover. Older rows lack activated_at,
        // which the null check below already handles without inspecting the schema.
        $query = DB::table('catalog_filter_revisions')->where('id', 1);
        $revision = ($lock ? $query->lockForUpdate() : $query)->first();

        return ($revision->activated_at ?? null) === null ? null : $revision;
    }

    public function read(): array
    {
        return DB::transaction(function () {
            $revision = $this->activeRevision();
            abort_unless($revision, 503, 'Activate catalog filters before using the filter API.');

            return ['version' => (int) $revision->version, 'filters' => $this->definitions()];
        });
    }

    public function forSection(string $section): array
    {
        return DB::transaction(function () use ($section) {
            $revision = $this->activeRevision();
            abort_unless($revision, 503, 'Activate catalog filters before using the filter API.');
            // A committed filter change advances the revision in the same transaction.
            return Cache::remember("catalog:filters:{$revision->version}:$section", 60,
                fn () => $this->definitions($section));
        });
    }

    // Called in the same transaction as the catalog audit event.
    public function replace(int $version, array $filters): array
    {
        $revision = $this->activeRevision(true);
        abort_unless($revision, 503, 'Activate catalog filters before using the filter API.');
        abort_unless((int) $revision->version === $version, 409, 'Filter configuration has changed.');
        $this->validateLabels($filters, DB::table('languages')->pluck('code')->all());
        $before = ['version' => $version, 'filters' => $this->definitions()];
        $this->replaceDefinitions($filters);
        DB::table('catalog_filter_revisions')->where('id', 1)->increment('version');

        return $before;
    }

    private function definitions(?string $section = null): array
    {
        $filters = DB::table('catalog_filters as filter')->where('filter.scope', 'product')
            ->where('filter.legacy_managed', true)->whereNull('filter.archived_at');
        if ($section !== null) {
            $filters->join('catalog_filter_sections as sections', 'sections.filter_id', '=', 'filter.id')->where('sections.section', $section);
        }
        $rows = $filters->orderBy('filter.position')->orderBy('filter.id')->get(['filter.id', 'filter.key', 'filter.source']);
        if ($rows->isEmpty()) {
            return [];
        }

        $ids = $rows->pluck('id')->all();
        $labels = DB::table('catalog_filter_translations')->whereIntegerInRaw('filter_id', $ids)->orderBy('locale')->get()->groupBy('filter_id');
        $options = DB::table('catalog_filter_options')->whereIntegerInRaw('filter_id', $ids)->whereNull('archived_at')
            ->orderBy('position')->orderBy('id')->get()->groupBy('filter_id');
        $optionIds = $options->flatten(1)->pluck('id')->all();
        $optionLabels = DB::table('catalog_filter_option_translations')->whereIntegerInRaw('option_id', $optionIds)
            ->orderBy('locale')->get()->groupBy('option_id');
        $palette = DB::table('catalog_filter_palette')->whereIntegerInRaw('filter_id', $ids)->orderBy('position')->get()->groupBy('filter_id');
        $sections = $section === null
            ? DB::table('catalog_filter_sections')->whereIntegerInRaw('filter_id', $ids)->orderBy('position')->get()->groupBy('filter_id')
            : collect();
        $products = $section === null
            ? DB::table('catalog_product_filter_options')->whereIntegerInRaw('option_id', $optionIds)->orderBy('position')->get()->groupBy('option_id')
            : collect();
        $sources = [];
        foreach (self::SOURCE_TYPES as $name => [, $source]) {
            $sources[$source] = $name;
        }

        return $rows->map(function (object $row) use ($labels, $options, $optionLabels, $palette, $sections, $products, $sources, $section) {
            $filter = [
                'key' => $row->key,
                'source' => $sources[$row->source],
                'labels' => $labels->get($row->id, collect())->pluck('label', 'locale')->all(),
                'sections' => $section === null ? $sections->get($row->id, collect())->pluck('section')->all() : [$section],
                'options' => $options->get($row->id, collect())->map(function (object $option) use ($section, $optionLabels, $products) {
                    $value = [
                        'key' => $option->key,
                        'labels' => $optionLabels->get($option->id, collect())->pluck('label', 'locale')->all(),
                    ];

                    return $section === null
                        ? $value + ['product_ids' => $products->get($option->id, collect())->pluck('product_id')->map(fn ($id) => (int) $id)->all()]
                        : $value + ['id' => (int) $option->id];
                })->all(),
            ];
            if ($palette->has($row->id)) {
                $filter['color_keys'] = $palette[$row->id]->pluck('color_key')->all();
            }

            return $section === null ? $filter : $filter + ['id' => (int) $row->id];
        })->all();
    }

    private function replaceDefinitions(array $filters): void
    {
        $products = $this->validatedProducts($filters);
        $definitions = DB::table('catalog_filters')->where('scope', 'product')->get()->keyBy('key');
        $usedKeys = array_fill_keys([...$definitions->keys()->all(), ...array_column($filters, 'key')], true);
        DB::table('catalog_filters')->where('scope', 'product')->where('legacy_managed', true)->whereNull('archived_at')
            ->whereNotIn('key', array_column($filters, 'key'))->update(['archived_at' => now()]);

        foreach ($filters as $position => $filter) {
            [$kind, $source] = self::SOURCE_TYPES[$filter['source']];
            $existing = $definitions->get($filter['key']);
            if ($existing !== null && ! $existing->legacy_managed && $existing->source !== $source) {
                // Generated defaults must keep their category attachments when a legacy admin uses their key.
                $base = substr($filter['key'], 0, 36).'-variant';
                $key = $base;
                for ($index = 2; isset($usedKeys[$key]); $index++) {
                    $key = $base.'-'.$index;
                }
                DB::table('catalog_filters')->where('id', $existing->id)->update(['key' => $key]);
                $usedKeys[$key] = true;
                $existing = null;
            }
            $values = [
                'scope' => 'product', 'key' => $filter['key'], 'kind' => $kind, 'source' => $source,
                'position' => $position, 'legacy_managed' => true, 'archived_at' => null,
            ];
            if ($existing === null) {
                $filterId = DB::table('catalog_filters')->insertGetId($values);
            } else {
                $filterId = (int) $existing->id;
                DB::table('catalog_filters')->where('id', $filterId)->update($values);
            }

            $this->replaceLabels('catalog_filter_translations', 'filter_id', $filterId, $filter['labels']);
            $this->replaceOrder('catalog_filter_sections', $filterId, 'section', $filter['sections']);
            $this->replaceOrder('catalog_filter_palette', $filterId, 'color_key', $filter['color_keys'] ?? []);
            $this->replaceOptions($filterId, $filter['options']);
            if ($source === 'manual' && in_array('products', $filter['sections'], true)) {
                $linkedProducts = array_merge(...array_column($filter['options'], 'product_ids'));
                $categoryIds = array_unique(array_filter(array_intersect_key($products, array_flip($linkedProducts))));
                foreach ($categoryIds as $categoryId) {
                    DB::table('catalog_category_filters')->insertOrIgnore([
                        'category_id' => $categoryId, 'filter_id' => $filterId, 'position' => $position,
                    ]);
                }
            }
        }
    }

    public function replaceLabels(string $table, string $owner, int $id, array $labels): void
    {
        DB::table($table)->where($owner, $id)->whereNotIn('locale', array_keys($labels))->delete();
        $rows = [];
        foreach ($labels as $locale => $label) {
            $rows[] = [$owner => $id, 'locale' => $locale, 'label' => $label];
        }
        DB::table($table)->upsert($rows, [$owner, 'locale'], ['label']);
    }

    private function replaceOrder(string $table, int $filterId, string $column, array $items): void
    {
        DB::table($table)->where('filter_id', $filterId)->delete();
        $rows = [];
        foreach ($items as $position => $item) {
            $rows[] = ['filter_id' => $filterId, $column => $item, 'position' => $position];
        }
        DB::table($table)->insert($rows);
    }

    private function replaceOptions(int $filterId, array $options): void
    {
        $ids = DB::table('catalog_filter_options')->where('filter_id', $filterId)->pluck('id', 'key');
        DB::table('catalog_filter_options')->where('filter_id', $filterId)->whereNull('archived_at')
            ->whereNotIn('key', array_column($options, 'key'))->update(['archived_at' => now()]);

        foreach ($options as $position => $option) {
            $values = ['filter_id' => $filterId, 'key' => $option['key'], 'position' => $position, 'archived_at' => null];
            $optionId = $ids->get($option['key']);
            if ($optionId === null) {
                $optionId = DB::table('catalog_filter_options')->insertGetId($values);
            } else {
                DB::table('catalog_filter_options')->where('id', $optionId)->update($values);
            }
            $this->replaceLabels('catalog_filter_option_translations', 'option_id', (int) $optionId, $option['labels']);

            DB::table('catalog_product_filter_options')->where('filter_id', $filterId)->where('option_id', $optionId)
                ->whereIntegerNotInRaw('product_id', $option['product_ids'])->delete();
            $memberships = [];
            foreach ($option['product_ids'] as $order => $productId) {
                $memberships[] = ['product_id' => $productId, 'filter_id' => $filterId, 'option_id' => $optionId, 'position' => $order];
            }
            DB::table('catalog_product_filter_options')->upsert($memberships, ['product_id', 'filter_id', 'option_id'], ['position']);
        }
    }

    private function validatedProducts(array $filters): array
    {
        $ids = [];
        $paths = [];
        foreach ($filters as $filterIndex => $filter) {
            foreach ($filter['options'] as $optionIndex => $option) {
                foreach ($option['product_ids'] as $index => $productId) {
                    $ids[$productId] = true;
                    $paths[$productId][] = "filters.$filterIndex.options.$optionIndex.product_ids.$index";
                }
            }
        }
        $products = DB::table('products')->leftJoin('product_models', 'product_models.id', '=', 'products.product_model_id')
            ->whereIntegerInRaw('products.id', array_keys($ids))->pluck('product_models.category_id', 'products.id')->all();
        $errors = [];
        foreach (array_diff_key($paths, $products) as $missing) {
            foreach ($missing as $path) {
                $errors[$path] = 'The selected product does not exist.';
            }
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        return $products;
    }

    private function validateLabels(array $filters, array $locales): void
    {
        $groups = [];
        foreach ($filters as $index => $filter) {
            $groups["filters.$index.labels"] = $filter['labels'];
            foreach ($filter['options'] as $optionIndex => $option) {
                $groups["filters.$index.options.$optionIndex.labels"] = $option['labels'];
            }
        }
        $errors = [];
        foreach ($groups as $path => $labels) {
            foreach (array_diff(array_keys($labels), $locales) as $unknown) {
                $errors["$path.$unknown"] = 'The selected language does not exist.';
            }
            if (! array_filter($labels, fn ($label) => trim((string) $label) !== '')) {
                foreach (array_keys($labels) as $locale) {
                    $errors["$path.$locale"] = 'Enter a label in at least one language.';
                }
            }
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }
}
