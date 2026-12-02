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

        return response()->json($this->publicQuery($locale)->orderBy('c.id')->paginate(24)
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
        $query = DB::table('catalog_categories as c');
        Category::constrainPublic($query, 'c');
        $locale->join($query, 'category', 'c.id', 'ct');

        return $query->whereNotNull('ct.id')->select('c.id', 'ct.name', 'ct.slug', 'ct.description');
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
                'entity_type' => 'category', 'locale' => Language::defaultCode(), 'status' => 'published',
            ]);

            return response()->json($category, 201);
        });
    }
}
