<?php

namespace Modules\Website\Blog\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Blog\Http\Requests\Api\V1\StoreBlogTagRequest;
use Modules\Website\Blog\Http\Requests\Api\V1\UpdateBlogTagRequest;
use Modules\Website\Blog\Repositories\BlogTagRepo;

class BlogTagController extends BaseApiController
{
    public function index(Request $request, BlogTagRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function store(StoreBlogTagRequest $request, BlogTagRepo $repo): JsonResponse
    {
        return $repo->store($request);
    }

    public function show(string $id, BlogTagRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->show($validation['id']);
    }

    public function update(UpdateBlogTagRequest $request, string $id, BlogTagRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->update($request, $validation['id']);
    }

    public function destroy(string $id, BlogTagRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->destroy($validation['id']);
    }
}
