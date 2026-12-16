<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Services\CatalogCategoryFilters;
use Modules\Catalog\Services\CatalogProductAttributes;

final class CategoryFilterController
{
    public function __construct(private readonly CatalogCategoryFilters $filters) {}

    public function library(): JsonResponse
    {
        return response()->json($this->filters->library())->header('Cache-Control', 'no-store');
    }

    public function category(int $id): JsonResponse
    {
        Category::query()->findOrFail($id);

        return response()->json($this->filters->library($id))->header('Cache-Control', 'no-store');
    }

    public function fields(int $id, CatalogProductAttributes $attributes): JsonResponse
    {
        Category::query()->findOrFail($id);

        return response()->json(['fields' => $attributes->fields($id)])->header('Cache-Control', 'no-store');
    }

    public function store(Request $request): JsonResponse
    {
        return $this->save($request, null);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        return $this->save($request, $id);
    }

    private function save(Request $request, ?int $id): JsonResponse
    {
        $data = $request->validate([
            'version' => ['required', 'integer', 'min:1'],
            'definition' => ['required', 'array:kind,labels,unit_code,options'],
        ]);

        return response()->json(
            $this->filters->write($data['definition'], $id, (int) $data['version'], $request->user()),
            $id === null ? 201 : 200,
        );
    }
}
