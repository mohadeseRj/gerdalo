<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;

final class CatalogCategoryFilters
{
    public function __construct(private readonly CatalogFilterSettings $settings) {}

    public function library(?int $categoryId = null): array
    {
        return DB::transaction(function () use ($categoryId) {
            $revision = $this->settings->activeRevision();
            $ordered = $revision !== null && $categoryId !== null
                ? DB::table('catalog_category_filters')->where('category_id', $categoryId)->orderBy('position')
                    ->orderBy('filter_id')->pluck('filter_id')->map(fn ($id) => (int) $id)->all()
                : [];
            $filters = $revision === null ? [] : $this->definitions();
            $ids = array_column($filters, 'id');

            return [
                'available' => $revision !== null,
                'version' => $revision === null ? null : (int) $revision->version,
                'filters' => $filters,
                'filter_ids' => array_values(array_intersect($ordered, $ids)),
            ];
        });
    }

    public function definitions(?int $categoryId = null, bool $includeOptionKeys = false): array
    {
        $query = DB::table('catalog_filters as filter')->where('filter.scope', 'product')->whereNull('filter.archived_at')
            ->whereIn('filter.source', ['manual', 'variant_color', 'variant_size']);
        if ($categoryId === null) {
            $query->orderBy('filter.position');
        } else {
            $query->join('catalog_category_filters as link', 'link.filter_id', '=', 'filter.id')
                ->where('link.category_id', $categoryId)->orderBy('link.position');
        }
        $filters = $query->orderBy('filter.id')->get(['filter.id', 'filter.key', 'filter.kind', 'filter.source', 'filter.unit_code']);
        $ids = $filters->pluck('id')->all();
        $labels = DB::table('catalog_filter_translations')->whereIntegerInRaw('filter_id', $ids)->orderBy('locale')->get()->groupBy('filter_id');
        $options = DB::table('catalog_filter_options')->whereIntegerInRaw('filter_id', $ids)->whereNull('archived_at')
            ->orderBy('position')->orderBy('id')->get($includeOptionKeys ? ['id', 'filter_id', 'key'] : ['id', 'filter_id']);
        $optionLabels = DB::table('catalog_filter_option_translations')->whereIntegerInRaw('option_id', $options->pluck('id')->all())
            ->orderBy('locale')->get()->groupBy('option_id');
        $byFilter = $options->groupBy('filter_id');

        return $filters->map(fn (object $filter) => (array) $filter + [
            'labels' => $labels->get($filter->id, collect())->pluck('label', 'locale')->all(),
            'options' => $byFilter->get($filter->id, collect())->map(fn (object $option) => [
                'id' => (int) $option->id,
                'labels' => $optionLabels->get($option->id, collect())->pluck('label', 'locale')->all(),
            ] + ($includeOptionKeys ? ['key' => $option->key] : []))->all(),
        ])->all();
    }

    public function assign(int $categoryId, array $entries, bool $canCreate): void
    {
        abort_unless($this->settings->activeRevision(true), 409, 'Activate catalog filters before editing category filters.');
        $ids = [];
        $previous = DB::table('catalog_category_filters')->where('category_id', $categoryId)
            ->orderBy('position')->orderBy('filter_id')->pluck('filter_id')->map(fn ($id) => (int) $id)->all();
        $available = array_column($this->definitions(), 'id');
        $created = false;
        foreach ($entries as $index => $entry) {
            $path = "filter_entries.$index";
            if (isset($entry['id']) === isset($entry['definition'])) {
                throw ValidationException::withMessages([$path => 'Choose an existing filter or create one.']);
            }
            if (isset($entry['id'])) {
                $id = (int) $entry['id'];
                if (! in_array($id, $available) || in_array($id, $ids, true)) {
                    throw ValidationException::withMessages(["$path.id" => 'The filter is unavailable or already attached.']);
                }
            } else {
                abort_unless($canCreate, 403);
                $id = $this->saveDefinition($entry['definition'], null, "$path.definition.");
                $created = true;
            }
            $ids[] = $id;
        }
        // Existing connections outside this library are preserved.
        array_push($ids, ...array_values(array_diff($previous, $available)));
        DB::table('catalog_category_filters')->where('category_id', $categoryId)->whereIntegerNotInRaw('filter_id', $ids)->delete();
        DB::table('catalog_category_filters')->upsert(
            array_map(fn (int $id, int $position) => ['category_id' => $categoryId, 'filter_id' => $id, 'position' => $position], $ids, array_keys($ids)),
            ['category_id', 'filter_id'], ['position'],
        );
        if ($created) {
            DB::table('catalog_filter_revisions')->where('id', 1)->increment('version');
        }
    }

    public function attachDefaults(int $categoryId): void
    {
        if ($this->settings->activeRevision(true) === null) {
            return;
        }
        $defaults = DB::table('catalog_filters as filter')->where('filter.scope', 'product')->whereNull('filter.archived_at')
            ->whereIn('filter.source', ['variant_color', 'variant_size'])
            ->leftJoin('catalog_filter_sections as section', function ($join) {
                $join->on('section.filter_id', '=', 'filter.id')->where('section.section', 'products');
            })
            ->orderByRaw('section.filter_id IS NULL')->orderBy('filter.position')->orderBy('filter.id')
            ->get(['filter.id', 'filter.source'])->unique('source')->values();
        DB::table('catalog_category_filters')->insert($defaults->map(fn ($filter, int $position) => [
            'category_id' => $categoryId, 'filter_id' => $filter->id, 'position' => $position,
        ])->all());
    }

    public function write(array $definition, ?int $id, int $version, User $actor): array
    {
        return DB::transaction(function () use ($definition, $id, $version, $actor) {
            $revision = $this->settings->activeRevision(true);
            abort_unless($revision && (int) $revision->version === $version, 409, 'Filter library changed; reload before editing.');
            $saved = $this->saveDefinition($definition, $id);
            DB::table('catalog_filter_revisions')->where('id', 1)->increment('version');
            LogService::audit($actor, 'catalog', $id === null ? 'filter.create' : 'filter.update', [
                'version' => $version + 1,
            ], 'filter', $saved);

            return $this->library();
        }, 3);
    }

    private function saveDefinition(array $definition, ?int $id, string $prefix = ''): int
    {
        $existing = $id === null ? null : DB::table('catalog_filters')->where('scope', 'product')->whereNull('archived_at')
            ->whereIn('source', ['manual', 'variant_color', 'variant_size'])->find($id);
        abort_if($id !== null && $existing === null, 404);
        $locales = implode(',', DB::table('languages')->pluck('code')->all());
        $validator = Validator::make($definition, [
            'kind' => ['required', Rule::in(['multi_select', 'numeric_range', 'boolean', 'color'])],
            'labels' => ['required', "array:$locales"],
            'labels.*' => ['nullable', 'string', 'max:80'],
            'unit_code' => ['nullable', 'string', 'max:24'],
            'options' => ['present', 'array', 'list', 'max:25'],
            'options.*' => ['array:id,labels'],
            'options.*.id' => ['sometimes', 'integer', 'distinct'],
            'options.*.labels' => ['required', "array:$locales"],
            'options.*.labels.*' => ['nullable', 'string', 'max:80'],
        ]);
        if ($validator->fails()) {
            throw ValidationException::withMessages(collect($validator->errors()->toArray())->mapWithKeys(fn ($errors, $key) => [$prefix.$key => $errors])->all());
        }
        $data = $validator->validated();
        $kind = $data['kind'];
        $source = $existing->source ?? ($kind === 'color' ? 'variant_color' : 'manual');
        $optionBased = $kind === 'multi_select' && $source === 'manual';
        foreach (['labels' => $data['labels']] + collect($data['options'])->mapWithKeys(fn ($option, $i) => ["options.$i.labels" => $option['labels']])->all() as $key => $labels) {
            if (! array_filter($labels, fn ($label) => trim((string) $label) !== '')) {
                throw ValidationException::withMessages([$prefix.$key => 'Enter a label in at least one language.']);
            }
        }
        if (($existing !== null && $existing->kind !== $kind) || (! $optionBased && $data['options'] !== []) || ($optionBased && $data['options'] === [])) {
            throw ValidationException::withMessages([$prefix.'options' => 'The options do not match the filter type.']);
        }

        if ($existing === null) {
            $id = DB::table('catalog_filters')->insertGetId([
                'scope' => 'product', 'kind' => $kind, 'source' => $source, 'key' => 'filter-'.Str::lower(Str::random(18)),
                'position' => (int) DB::table('catalog_filters')->max('position') + 1,
                'unit_code' => $kind === 'numeric_range' ? ($data['unit_code'] ?? null) : null,
            ]);
        } elseif ($kind === 'numeric_range' && ($data['unit_code'] ?? null) !== $existing->unit_code) {
            if (DB::table('catalog_product_filter_values')->where('filter_id', $id)->exists()) {
                throw ValidationException::withMessages([$prefix.'unit_code' => 'The unit cannot change once values have been saved.']);
            }
            DB::table('catalog_filters')->where('id', $id)->update(['unit_code' => $data['unit_code'] ?? null]);
        }
        $this->settings->replaceLabels('catalog_filter_translations', 'filter_id', $id, $data['labels']);
        if ($optionBased) {
            $this->saveOptions($id, $data['options'], $prefix);
        }

        return $id;
    }

    private function saveOptions(int $filterId, array $options, string $prefix): void
    {
        $known = DB::table('catalog_filter_options')->where('filter_id', $filterId)->whereNull('archived_at')->pluck('id')
            ->map(fn ($id) => (int) $id)->all();
        $kept = [];
        foreach ($options as $position => $option) {
            if (isset($option['id'])) {
                $id = (int) $option['id'];
                if (! in_array($id, $known, true)) {
                    throw ValidationException::withMessages([$prefix."options.$position.id" => 'The option does not belong to this filter.']);
                }
                DB::table('catalog_filter_options')->where('id', $id)->update(['position' => $position]);
            } else {
                $id = DB::table('catalog_filter_options')->insertGetId([
                    'filter_id' => $filterId, 'key' => 'option-'.Str::lower(Str::random(18)), 'position' => $position,
                ]);
            }
            $kept[] = $id;
            $this->settings->replaceLabels('catalog_filter_option_translations', 'option_id', $id, $option['labels']);
        }
        DB::table('catalog_filter_options')->where('filter_id', $filterId)->whereNull('archived_at')
            ->whereIntegerNotInRaw('id', $kept)->update(['archived_at' => now()]);
    }
}
