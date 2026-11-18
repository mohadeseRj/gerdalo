<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Modules\Catalog\Models\Category;

class CategoryController
{
    public function index(Request $request)
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']]);
        return response()->json(Category::query()->select('id', 'name', 'slug')->orderBy('id')->paginate(24));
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
