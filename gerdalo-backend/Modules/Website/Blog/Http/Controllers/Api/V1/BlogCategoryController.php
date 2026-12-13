<?php

namespace Modules\Website\Blog\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Blog\Http\Requests\Api\V1\StoreBlogCategoryRequest;
use Modules\Website\Blog\Http\Requests\Api\V1\UpdateBlogCategoryRequest;
use Modules\Website\Blog\Repositories\BlogCategoryRepo;

class BlogCategoryController extends BaseApiController
{
    public function index(Request $request, BlogCategoryRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function store(StoreBlogCategoryRequest $request, BlogCategoryRepo $repo): JsonResponse
    {
        return $repo->store($request);
    }

    public function show(string $id, BlogCategoryRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->show($validation['id']);
    }

    public function update(UpdateBlogCategoryRequest $request, string $id, BlogCategoryRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->update($request, $validation['id']);
    }

    public function destroy(string $id, BlogCategoryRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->destroy($validation['id']);
    }
}
