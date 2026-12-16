<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Services\AdminTranslationService as Translations;
use Modules\Catalog\Services\CatalogCategoryFilters;
use Modules\Log\Services\LogService;

class AdminCategoryController
{
    public function __construct(private readonly CatalogCategoryFilters $filters) {}

    public function index(Request $request)
    {
        $data = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'search' => ['sometimes', 'string', 'max:200'],
        ]);
        $query = Category::query()->orderBy('position')->orderBy('id');
        if (isset($data['search'])) {
            $term = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], trim($data['search'])).'%';
            $query->whereHas('translations', fn ($translation) => $translation->whereRaw("name LIKE ? ESCAPE '!'", [$term]));
        }
        Translations::filter($query, $request, 'category');
        $page = $query->paginate($data['per_page'] ?? 20);
        $translations = Translations::map('category', $page->getCollection()->pluck('id')->all());
        $languages = Translations::languages();
        $codes = $languages->pluck('code')->all();
        $page->through(fn ($category) => $this->present($category, $translations[$category->id] ?? [], $codes));

        return response()->json(['languages' => $languages, 'categories' => $page]);
    }

    public function show(int $id)
    {
        $category = Category::findOrFail($id);
        $languages = Translations::languages();

        return response()->json(['languages' => $languages, 'category' => $this->present($category,
            Translations::map('category', [$id])[$id] ?? [], $languages->pluck('code')->all())]);
    }

    public function store(Request $request)
    {
        return $this->write($request, null);
    }

    public function update(Request $request, int $id)
    {
        return $this->write($request, $id);
    }

    private function write(Request $request, ?int $id)
    {
        $codes = Translations::languages()->pluck('code')->all();
        $data = $request->validate(Translations::rules('category', $codes) + [
            'is_active' => ['sometimes', 'boolean'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:2147483647'],
            'published_at' => ['nullable', 'date'],
            'version' => [$id ? 'required' : 'prohibited', 'integer', 'min:1'],
            'filter_entries' => [$id ? 'sometimes' : 'prohibited', 'array', 'list', 'max:100'],
            'filter_entries.*' => ['required', 'array:id,definition'],
            'filter_entries.*.id' => ['sometimes', 'integer', 'min:1'],
            'filter_entries.*.definition' => ['sometimes', 'required', 'array:kind,labels,unit_code,options'],
        ]);

        return Translations::write('category', $id, $data['translations'], function () use ($request, $id, $data, $codes) {
            $category = $id ? Category::query()->lockForUpdate()->findOrFail($id) : new Category();
            abort_if($id && $category->version !== (int) $data['version'], 409, 'Category changed; reload before editing.');
            $existing = $id ? (Translations::map('category', [$id])[$id] ?? []) : [];
            $changes = Translations::prepare('category', $data['translations'], $existing);
            $combined = $changes + $existing;
            $legacy = Translations::legacyValues($combined, array_keys($combined));
            $category->fill([
                'name' => $legacy['name'], 'slug' => Translations::legacySlug('catalog_categories', $legacy['slug'] ?? null, $category->id),
                'is_active' => $data['is_active'] ?? $category->is_active ?? true, 'position' => $data['position'] ?? $category->position ?? 0,
                'version' => $id ? $category->version + 1 : 1,
            ]);
            if (array_key_exists('published_at', $data)) $category->published_at = $data['published_at'];
            $category->save();
            if (isset($data['filter_entries'])) {
                $this->filters->assign($category->id, $data['filter_entries'], $request->user()->can('catalog.filters.manage'));
                LogService::audit($request->user(), 'catalog', 'category.filters.update', [
                    'after' => $this->filters->library($category->id)['filter_ids'],
                ], 'category', $category->id);
            } elseif (! $id) {
                $this->filters->attachDefaults($category->id);
            }
            Translations::save($request, $category, 'category', $changes, $existing);

            return response()->json($this->present($category->fresh(), Translations::map('category', [$category->id])[$category->id] ?? [], $codes), $id ? 200 : 201);
        });
    }

    private function present(Category $category, array $translations, array $codes): array
    {
        return [
            'id' => $category->id, 'is_active' => $category->is_active, 'position' => $category->position,
            'version' => $category->version, 'published_at' => $category->published_at,
            'translations' => (object) $translations, 'translation_completeness' => Translations::completeness($translations, [], $codes),
            'created_at' => $category->created_at, 'updated_at' => $category->updated_at,
        ];
    }
}
