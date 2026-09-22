<?php

namespace Modules\Website\Blog\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Blog\Http\Requests\Api\V1\StoreBlogCommentRequest;
use Modules\Website\Blog\Repositories\BlogCommentRepo;

/**
 * Public API for blog comments: list approved; guest submit; like requires auth.
 */
class PublicBlogCommentController extends BaseApiController
{
    /**
     * Submit a guest comment (name, email, body). No auth. Status pending.
     */
    public function store(StoreBlogCommentRequest $request, BlogCommentRepo $repo): JsonResponse
    {
        return $repo->store($request);
    }

    public function like(string $commentId, BlogCommentRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($commentId, 'commentId');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->like($validation['id']);
    }

    public function unlike(string $commentId, BlogCommentRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($commentId, 'commentId');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->unlike($validation['id']);
    }

    /**
     * List approved comments for a blog. Optional JWT sets liked_by_current_user.
     */
    public function index(Request $request, string $blogId, BlogCommentRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($blogId, 'blogId');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->indexForBlog($request, $validation['id']);
    }

    public function latest(Request $request, BlogCommentRepo $repo): JsonResponse
    {
        return $repo->latestApproved($request);
    }
}
