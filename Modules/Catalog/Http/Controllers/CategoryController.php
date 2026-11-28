<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Modules\Catalog\Models\Category;

class CategoryController
{
    public function index(Request $request)
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']]);
        $locale = \App\Services\ContentLocale::fromRequest($request);
        $query = \Illuminate\Support\Facades\DB::table('catalog_categories as c')->select('c.id');
        $locale->join($query,'category','c.id','ct');
        $locale->select($query,'ct',['name'=>['c.name','name'],'slug'=>['c.slug','slug'],'description'=>['NULL','description']]);
        return response()->json($query->orderBy('c.id')->paginate(24)->through(fn ($row) => $locale->present($row)));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', 'regex:/^[\pL\pN]+(?:-[\pL\pN]+)*$/u', 'unique:catalog_categories,slug'],
        ]);
        return response()->json(Category::create($data), 201);
    }
}
