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

    public function reorder(Request $request)
    {
        $rows = $request->validate([
            'rows' => 'required|array|list|max:100', 'rows.*.id' => 'required|integer|distinct',
            'rows.*.version' => 'required|integer|min:1',
        ])['rows'];
        \Illuminate\Support\Facades\DB::transaction(function () use ($rows, $request) {
            $categories = Category::orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $positions = $categories->whereIn('id', array_column($rows, 'id'))->pluck('position')->sort()->values();
            $offset = $positions->first();
            foreach ($rows as $index => $row) {
                $category = $categories->get($row['id']);
                abort_if(!$category || $category->version !== (int) $row['version'], 409);
                $category->update(['position' => $offset + $index, 'version' => $category->version + 1]);
            }
            LogService::audit($request->user(), 'catalog', 'category.reorder', ['ids' => array_column($rows, 'id')]);
        });
        return response()->noContent();
    }

    private function write(Request $request, ?int $id)
    {
        $codes = Translations::languages()->pluck('code')->all();
        $data = $request->validate(Translations::rules('category', $codes) + [
            'is_active' => ['sometimes', 'boolean'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:2147483647'],
            'parent_id' => ['nullable', 'integer', 'exists:catalog_categories,id'],
            'model_defaults' => 'sometimes|array:image_id,guide_id,days,notes,specs,sizes,size_image_id',
            'model_defaults.size_image_id' => 'nullable|integer|min:1',
            'model_defaults.image_id' => 'nullable|integer|min:1',
            'model_defaults.guide_id' => 'nullable|integer|min:1',
            'model_defaults.days' => 'nullable|integer|min:0|max:365',
            'model_defaults.notes' => 'nullable|string|max:5000',
            'model_defaults.specs' => 'sometimes|array|list|max:100',
            'model_defaults.specs.*' => 'required|string|max:120|distinct',
            'model_defaults.sizes' => 'nullable|string|max:10000',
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
            if (array_key_exists('parent_id', $data)) {
                $parent = $data['parent_id'];
                while ($parent) {
                    abort_if((int) $parent === $id, 422, 'دسته نمی‌تواند زیرمجموعهٔ خودش باشد.');
                    $parent = Category::lockForUpdate()->findOrFail($parent)->parent_id;
                }
                $category->parent_id = $data['parent_id'];
            }
            if (isset($data['model_defaults'])) {
                $files = new \Modules\Catalog\Services\RawCatalogMedia;
                foreach (['image_id' => 'photo', 'guide_id' => 'mockup', 'size_image_id' => 'photo'] as $field => $kind) {
                    $file = $data['model_defaults'][$field] ?? null;
                    if ($file != ($category->model_defaults[$field] ?? null)) abort_unless($request->user()->can('catalog.images.manage'), 403);
                    if ($file) abort_unless($files->eligible($kind)->whereKey($file)->exists(), 422);
                }
                $category->model_defaults = $data['model_defaults'];
            }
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
            'parent_id' => $category->parent_id, 'model_defaults' => $category->model_defaults,
            'affected_products' => \Modules\Catalog\Models\Product::whereHas('productModel', fn ($query) => $query->where('category_id', $category->id))->count(),
            'version' => $category->version, 'published_at' => $category->published_at,
            'translations' => (object) $translations, 'translation_completeness' => Translations::completeness($translations, [], $codes),
            'created_at' => $category->created_at, 'updated_at' => $category->updated_at,
        ];
    }
}
