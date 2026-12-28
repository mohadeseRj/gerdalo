<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Services\ContentLocale;
use App\Models\Language;
use Modules\Catalog\Models\Category;

class CategoryController
{
    public function index(Request $request)
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']]);
        $locale = ContentLocale::fromRequest($request);

        return response()->json($this->publicQuery($locale)->when($request->integer('id') > 0, fn ($q) => $q->where('c.id', $request->integer('id')))
            ->orderBy('c.position')->orderBy('c.id')->paginate(24)
            ->through(fn ($row) => $locale->present($row)));
    }

    public function show(Request $request, string $slug)
    {
        $locale = ContentLocale::fromRequest($request);
        $category = $this->publicQuery($locale)->where('ct.slug', $slug)->first();
        abort_unless($category, 404);
        $category->available_locales = $locale->availableLocales('category', $category->id);

        return response()->json($locale->present($category));
    }

    private function publicQuery(ContentLocale $locale)
    {
        return Category::publicQuery($locale)->selectSub(\Modules\Catalog\Models\ProductModel::publishedRaw()->whereColumn('category_id', 'c.id')
            ->selectRaw('count(*)'), 'raw_count')->addSelect('c.id', 'c.parent_id', 'ct.name', 'ct.slug', 'ct.description')
            ->leftJoin('media as category_image', function ($join) {
                $join->on('category_image.id', '=', 'c.model_defaults->image_id')->where('category_image.is_private', false)
                    ->whereNull('category_image.deleted_at');
            })->addSelect('category_image.path as image_path');
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', 'regex:/^[\pL\pN]+(?:-[\pL\pN]+)*$/u', 'unique:catalog_categories,slug'],
        ]);
        return DB::transaction(function () use ($data) {
            $category = Category::create($data);
            $category->translations()->create($data + [
                'entity_type' => 'category', 'locale' => Language::defaultCode(), 'status' => 'draft',
            ]);

            return response()->json($category, 201);
        });
    }
}
