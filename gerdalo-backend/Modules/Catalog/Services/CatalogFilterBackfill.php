<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use RuntimeException;

final class CatalogFilterBackfill
{
    public function run(bool $apply, bool $activate = false): array
    {
        if ($activate && (! $apply || ! Schema::hasColumn('catalog_filter_revisions', 'activated_at'))) {
            throw new RuntimeException('Run the catalog filter cutover schema migration before activating the transfer.');
        }

        return DB::transaction(function () use ($apply, $activate) {
            $stagingExists = Schema::hasTable('catalog_filter_revisions');
            $revisions = $stagingExists ? DB::table('catalog_filter_revisions')->where('id', 1) : null;
            $target = $apply ? $revisions?->lockForUpdate()->first() : $revisions?->first();
            if (($target->activated_at ?? null) !== null) {
                return ['status' => 'already_active', 'version' => (int) $target->version];
            }
            if (! Schema::hasTable('catalog_filter_configuration')) {
                throw new RuntimeException('The legacy catalog filter table is absent and relational filters are not active.');
            }
            $hasSnapshot = ($target->legacy_checksum ?? null) !== null;

            $source = DB::table('catalog_filter_configuration')->where('id', 1);
            $legacy = ($apply ? $source->lockForUpdate() : $source)->first();
            if ($legacy === null) {
                throw new RuntimeException('The legacy catalog filter configuration is missing.');
            }

            $filters = json_decode($legacy->filters, true, flags: JSON_THROW_ON_ERROR);
            if (! is_array($filters) || ! array_is_list($filters)) {
                throw new RuntimeException('The legacy catalog filters must be a list.');
            }

            $issues = [];
            $rows = $this->mapLegacy($filters, $issues);
            $legacyCounts = $this->sourceCounts($filters);
            $products = $this->resolveProducts($rows, $issues);
            $this->validateTranslations($rows, $issues);

            $version = (int) $legacy->version;
            $checksum = hash('sha256', $legacy->filters);
            $report = [
                'legacy_version' => $version,
                'legacy_checksum' => $checksum,
                'products_without_model' => DB::table('products')->leftJoin('product_models', 'product_models.id', '=', 'products.product_model_id')
                    ->whereNull('product_models.id')->count(),
                'legacy' => $legacyCounts,
                'relational' => null,
                'parity' => null,
                'issues' => $issues,
            ];
            if ($issues !== []) {
                return ['status' => 'blocked'] + $report;
            }

            if (! $stagingExists) {
                if ($apply) {
                    throw new RuntimeException('Run the relational catalog filter schema migration before applying the transfer.');
                }

                return ['status' => 'ready'] + $report;
            }
            if (! $apply && ! $hasSnapshot) {
                return ['status' => 'ready'] + $report;
            }
            $this->addCategoryLinks($rows, $products);
            if ($hasSnapshot && ! $activate) {
                if ($target->legacy_checksum !== $checksum || (int) $target->version !== $version) {
                    return ['status' => 'legacy_changed'] + $report;
                }

                return ['status' => 'already_transferred'] + $this->verify($rows, count($filters), $report);
            }
            if ($hasSnapshot) {
                if (DB::table('catalog_product_filter_values')->exists() || DB::table('catalog_filters')->where('scope', 'blog')->exists()) {
                    throw new RuntimeException('Native filter data exists in the staging tables.');
                }
                // Refresh a shadow copy of the legacy data without touching an active revision.
                foreach (array_reverse(array_keys($rows)) as $table) {
                    DB::table($table)->delete();
                }
            }
            foreach ([...array_keys($rows), 'catalog_product_filter_values'] as $table) {
                if (DB::table($table)->exists()) {
                    throw new RuntimeException("Catalog filter staging is not empty ($table).");
                }
            }

            foreach ($rows as $table => $records) {
                foreach (array_chunk($records, 100) as $batch) {
                    DB::table($table)->insert($batch);
                }
            }

            $report = $this->verify($rows, count($filters), $report);
            $revision = ['id' => 1, 'version' => $version, 'legacy_checksum' => $checksum];
            if ($activate) {
                DB::table('catalog_filters')->where('position', '<', count($filters))->update(['legacy_managed' => true]);
                $revision['activated_at'] = now();
            }
            DB::table('catalog_filter_revisions')->updateOrInsert(['id' => 1], $revision);

            return ['status' => $activate ? 'activated' : 'transferred'] + $report;
        });
    }

    private function mapLegacy(array $filters, array &$issues): array
    {
        $rows = array_fill_keys([
            'catalog_filters', 'catalog_filter_translations', 'catalog_filter_options',
            'catalog_filter_option_translations', 'catalog_filter_sections', 'catalog_filter_palette',
            'catalog_product_filter_options', 'catalog_category_filters',
        ], []);

        foreach ($filters as $position => $filter) {
            $key = $filter['key'];
            $source = CatalogFilterSettings::SOURCE_TYPES[$filter['source']] ?? null;
            if ($source === null) {
                $issues[] = ['type' => 'unknown_source', 'filter' => $key, 'source' => $filter['source']];

                continue;
            }
            [$kind, $source] = $source;
            $filterId = $position + 1;
            $rows['catalog_filters'][] = [
                'id' => $filterId, 'scope' => 'product', 'key' => $key,
                'kind' => $kind, 'source' => $source, 'position' => $position,
                'unit_code' => null, 'archived_at' => null,
            ];
            foreach ($filter['labels'] as $locale => $label) {
                $rows['catalog_filter_translations'][] = ['filter_id' => $filterId, 'locale' => $locale, 'label' => $label];
            }
            foreach ($filter['sections'] as $order => $section) {
                if (! in_array($section, CatalogFilters::SECTIONS, true)) {
                    $issues[] = ['type' => 'unknown_section', 'filter' => $key, 'section' => $section];

                    continue;
                }
                $rows['catalog_filter_sections'][] = ['filter_id' => $filterId, 'section' => $section, 'position' => $order];
            }
            foreach ($filter['color_keys'] ?? [] as $order => $color) {
                if (! in_array($color, CatalogColorPalette::keys(), true)) {
                    $issues[] = ['type' => 'unknown_color', 'filter' => $key, 'color' => $color];

                    continue;
                }
                $rows['catalog_filter_palette'][] = ['filter_id' => $filterId, 'color_key' => $color, 'position' => $order];
            }
            foreach ($filter['options'] as $order => $option) {
                $optionId = count($rows['catalog_filter_options']) + 1;
                $rows['catalog_filter_options'][] = [
                    'id' => $optionId, 'filter_id' => $filterId, 'key' => $option['key'],
                    'position' => $order, 'swatch' => null, 'archived_at' => null,
                ];
                foreach ($option['labels'] as $locale => $label) {
                    $rows['catalog_filter_option_translations'][] = ['option_id' => $optionId, 'locale' => $locale, 'label' => $label];
                }
                foreach ($option['product_ids'] as $productOrder => $id) {
                    $rows['catalog_product_filter_options'][] = [
                        'product_id' => (int) $id, 'filter_id' => $filterId, 'option_id' => $optionId, 'position' => $productOrder,
                    ];
                }
            }
        }

        return $rows;
    }

    private function resolveProducts(array $rows, array &$issues): array
    {
        $ids = array_unique(array_column($rows['catalog_product_filter_options'], 'product_id'));
        $products = DB::table('products')->leftJoin('product_models', 'product_models.id', '=', 'products.product_model_id')
            ->whereIntegerInRaw('products.id', $ids)->pluck('product_models.category_id', 'products.id')->all();
        $filterKeys = array_column($rows['catalog_filters'], 'key', 'id');
        $optionKeys = array_column($rows['catalog_filter_options'], 'key', 'id');
        foreach ($rows['catalog_product_filter_options'] as $row) {
            if (! array_key_exists($row['product_id'], $products)) {
                $issues[] = [
                    'type' => 'missing_product', 'filter' => $filterKeys[$row['filter_id']],
                    'option' => $optionKeys[$row['option_id']], 'product_id' => $row['product_id'],
                ];
            }
        }

        return $products;
    }

    private function validateTranslations(array $rows, array &$issues): void
    {
        $languages = array_fill_keys(DB::table('languages')->pluck('code')->all(), true);
        $filters = array_column($rows['catalog_filters'], 'key', 'id');
        $options = array_column($rows['catalog_filter_options'], null, 'id');
        foreach ($rows['catalog_filter_translations'] as $row) {
            if (! isset($languages[$row['locale']])) {
                $issues[] = ['type' => 'unmapped_locale', 'filter' => $filters[$row['filter_id']], 'locale' => $row['locale']];
            }
        }
        foreach ($rows['catalog_filter_option_translations'] as $row) {
            if (! isset($languages[$row['locale']])) {
                $option = $options[$row['option_id']];
                $issues[] = [
                    'type' => 'unmapped_locale', 'filter' => $filters[$option['filter_id']],
                    'option' => $option['key'], 'locale' => $row['locale'],
                ];
            }
        }
    }

    private function addCategoryLinks(array &$rows, array $products): void
    {
        $productFilters = array_column(array_filter(
            $rows['catalog_filter_sections'], fn (array $row) => $row['section'] === 'products',
        ), 'filter_id');
        $catalogFilters = array_intersect_key(array_column($rows['catalog_filters'], null, 'id'), array_flip($productFilters));
        $categoryIds = DB::table('catalog_categories')->orderBy('id')->pluck('id');
        $usedKeys = array_fill_keys(array_column($rows['catalog_filters'], 'key'), true);

        foreach ([
            'variant_color' => ['color', 'color', ['fa' => 'رنگ', 'en' => 'Color']],
            'variant_size' => ['size', 'multi_select', ['fa' => 'سایز', 'en' => 'Size']],
        ] as $source => [$key, $kind, $labels]) {
            $existing = array_find($catalogFilters, fn (array $filter) => $filter['source'] === $source);
            if ($existing === null) {
                $baseKey = $key;
                for ($suffix = 1; isset($usedKeys[$key]); $suffix++) {
                    $key = $baseKey.'-variant'.($suffix === 1 ? '' : '-'.$suffix);
                }
                $position = count($rows['catalog_filters']);
                $existing = [
                    'id' => $position + 1, 'scope' => 'product', 'key' => $key, 'kind' => $kind, 'source' => $source,
                    'position' => $position, 'unit_code' => null, 'archived_at' => null,
                ];
                $rows['catalog_filters'][] = $existing;
                $languages = DB::table('languages')->pluck('code')->all();
                $translations = array_intersect_key($labels, array_flip($languages));
                if ($translations === []) {
                    $default = DB::table('language_settings')->where('id', 1)->value('default_code');
                    $translations = [$default => $labels['en']];
                }
                foreach ($translations as $locale => $label) {
                    $rows['catalog_filter_translations'][] = ['filter_id' => $existing['id'], 'locale' => $locale, 'label' => $label];
                }
            }
            foreach ($categoryIds as $categoryId) {
                $rows['catalog_category_filters'][] = [
                    'category_id' => (int) $categoryId, 'filter_id' => $existing['id'], 'position' => $existing['position'],
                ];
            }
        }

        $connections = [];
        foreach ($rows['catalog_product_filter_options'] as $row) {
            $filter = $catalogFilters[$row['filter_id']] ?? null;
            $categoryId = $products[$row['product_id']];
            if ($filter !== null && $filter['source'] === 'manual' && $categoryId !== null) {
                $connections[$categoryId][$filter['id']] = [
                    'category_id' => (int) $categoryId, 'filter_id' => $filter['id'], 'position' => $filter['position'],
                ];
            }
        }
        foreach ($connections as $links) {
            array_push($rows['catalog_category_filters'], ...array_values($links));
        }
    }

    private function verify(array $expected, int $legacyFilterCount, array $report): array
    {
        $actual = [];
        foreach ($expected as $table => $rows) {
            $actual[$table] = DB::table($table)->get($rows ? array_keys($rows[0]) : ['*'])
                ->map(fn (object $row) => (array) $row)->all();
            if ($this->sorted($actual[$table]) !== $this->sorted($rows)) {
                throw new RuntimeException("Catalog filter transfer parity failed ($table).");
            }
        }
        $report['generated_filters'] = array_values(array_column(
            array_filter($actual['catalog_filters'], fn (array $filter) => $filter['id'] > $legacyFilterCount), 'key',
        ));
        $report['category_links'] = count($actual['catalog_category_filters']);
        $actual['catalog_filters'] = array_filter($actual['catalog_filters'], fn (array $row) => $row['id'] <= $legacyFilterCount);
        $actual['catalog_filter_translations'] = array_filter(
            $actual['catalog_filter_translations'], fn (array $row) => $row['filter_id'] <= $legacyFilterCount,
        );
        $report['relational'] = $this->counts($actual);
        $report['parity'] = $report['relational'] === $report['legacy'];
        if (! $report['parity']) {
            throw new RuntimeException('Catalog filter count parity failed.');
        }

        return $report;
    }

    private function counts(array $rows): array
    {
        return [
            'definitions' => count($rows['catalog_filters']),
            'options' => count($rows['catalog_filter_options']),
            'translations' => count($rows['catalog_filter_translations']) + count($rows['catalog_filter_option_translations']),
            'product_option_pairs' => count($rows['catalog_product_filter_options']),
            'section_settings' => count($rows['catalog_filter_sections']),
            'palette_settings' => count($rows['catalog_filter_palette']),
        ];
    }

    private function sourceCounts(array $filters): array
    {
        $counts = [
            'definitions' => count($filters), 'options' => 0, 'translations' => 0,
            'product_option_pairs' => 0, 'section_settings' => 0, 'palette_settings' => 0,
        ];
        foreach ($filters as $filter) {
            $counts['options'] += count($filter['options']);
            $counts['translations'] += count($filter['labels']);
            $counts['section_settings'] += count($filter['sections']);
            $counts['palette_settings'] += count($filter['color_keys'] ?? []);
            foreach ($filter['options'] as $option) {
                $counts['translations'] += count($option['labels']);
                $counts['product_option_pairs'] += count($option['product_ids']);
            }
        }

        return $counts;
    }

    private function sorted(array $rows): array
    {
        $normalized = array_map(function (array $row) {
            ksort($row);

            return json_encode(array_map(fn ($value) => $value === null ? null : (string) $value, $row), JSON_THROW_ON_ERROR);
        }, $rows);
        sort($normalized, SORT_STRING);

        return $normalized;
    }
}
