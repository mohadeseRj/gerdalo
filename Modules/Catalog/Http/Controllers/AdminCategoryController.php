<?php

namespace Modules\Catalog\Http\Controllers;

use App\Models\Language;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Services\AdminTranslationService;

class AdminCategoryController
{
    private array $fields = ['description', 'print_description'];

    public function index(Request $request)
    {
        $data = $request->validate(['page' => ['sometimes','integer','min:1'], 'per_page' => ['sometimes','integer','min:1','max:100'], 'search' => ['sometimes','string','max:200']]);
        $query = Category::query()->orderBy('position')->orderBy('id');
        if (isset($data['search'])) {
            $term = '%'.str_replace(['!','%','_'], ['!!','!%','!_'], trim($data['search'])).'%';
            $query->whereExists(fn ($q) => $q->selectRaw('1')->from('content_translations as t')->whereColumn('t.category_id','catalog_categories.id')->whereRaw("t.name LIKE ? ESCAPE '!'", [$term]));
        }
        $page = $query->paginate($data['per_page'] ?? 20);
        $translations = AdminTranslationService::map('category', $page->getCollection()->pluck('id')->all());
        $page->through(fn ($category) => $this->present($category, $translations[$category->id] ?? []));
        return response()->json(['languages' => AdminTranslationService::languages(), 'categories' => $page]);
    }

    public function show(int $id)
    {
        $category = Category::findOrFail($id);
        return response()->json(['languages' => AdminTranslationService::languages(), 'category' => $this->present($category, AdminTranslationService::map('category', [$id])[$id] ?? [])]);
    }

    public function store(Request $request)
    {
        $data = AdminTranslationService::validate($request, 'category', null, $this->fields);
        return DB::transaction(function () use ($data) {
            $default = $data['translations'][Language::defaultCode()];
            $category = Category::create(['name' => trim($default['name']), 'slug' => AdminTranslationService::normalizeSlug($default['slug']), 'is_active' => $data['is_active'] ?? true, 'position' => $data['position'] ?? 0]);
            AdminTranslationService::save('category', $category->id, $data['translations'], $this->fields);
            return response()->json($this->present($category->fresh(), AdminTranslationService::map('category', [$category->id])[$category->id] ?? []), 201);
        });
    }

    public function update(Request $request, int $id)
    {
        $category = Category::findOrFail($id);
        $data = AdminTranslationService::validate($request, 'category', $id, $this->fields);
        return DB::transaction(function () use ($category, $data) {
            $default = $data['translations'][Language::defaultCode()];
            $category->update(['name' => trim($default['name']), 'slug' => AdminTranslationService::normalizeSlug($default['slug']), 'is_active' => $data['is_active'] ?? $category->is_active, 'position' => $data['position'] ?? $category->position]);
            AdminTranslationService::save('category', $category->id, $data['translations'], $this->fields);
            return response()->json($this->present($category->fresh(), AdminTranslationService::map('category', [$category->id])[$category->id] ?? []));
        });
    }

    private function present(Category $category, array $translations): array
    {
        return ['id'=>$category->id, 'is_active'=>(bool)$category->is_active, 'position'=>(int)$category->position, 'translations'=>$translations, 'created_at'=>$category->created_at, 'updated_at'=>$category->updated_at];
    }
}
