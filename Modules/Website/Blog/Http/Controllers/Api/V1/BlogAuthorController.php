<?php

namespace Modules\Website\Blog\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Blog\Http\Requests\Api\V1\StoreBlogAuthorRequest;
use Modules\Website\Blog\Http\Requests\Api\V1\UpdateBlogAuthorRequest;
use Modules\Website\Blog\Repositories\BlogAuthorRepo;

class BlogAuthorController extends BaseApiController
{
    public function index(Request $request, BlogAuthorRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function store(StoreBlogAuthorRequest $request, BlogAuthorRepo $repo): JsonResponse
    {
        return $repo->store($request);
    }

    public function show(string $id, BlogAuthorRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->show($validation['id']);
    }

    public function update(UpdateBlogAuthorRequest $request, string $id, BlogAuthorRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->update($request, $validation['id']);
    }

    public function destroy(string $id, BlogAuthorRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->destroy($validation['id']);
    }
}
