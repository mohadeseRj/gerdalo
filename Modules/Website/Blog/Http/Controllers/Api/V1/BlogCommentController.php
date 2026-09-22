<?php

namespace Modules\Website\Blog\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Blog\Http\Requests\Api\V1\UpdateBlogCommentRequest;
use Modules\Website\Blog\Repositories\BlogCommentRepo;

/**
 * Admin API for blog comments: list, show, update, approve, reject, soft delete.
 */
class BlogCommentController extends BaseApiController
{
    public function index(Request $request, BlogCommentRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function show(string $id, BlogCommentRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->show($validation['id']);
    }

    public function approve(string $id, BlogCommentRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->approve($validation['id']);
    }

    public function reject(string $id, BlogCommentRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->reject($validation['id']);
    }

    public function update(UpdateBlogCommentRequest $request, string $id, BlogCommentRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->update($request, $validation['id']);
    }

    public function destroy(string $id, BlogCommentRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->destroy($validation['id']);
    }
}
