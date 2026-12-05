<?php

namespace Modules\Website\Blog\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Repositories\FaqRepo;

/**
 * Public FAQ API – read-only access to FAQs for blogs and other entities.
 * No authentication required.
 */
class PublicFaqController extends BaseApiController
{
    use ApiResponse;

    /**
     * Get FAQs for a specific blog (first use case).
     */
    public function forBlog(Request $request, string $blogId, FaqRepo $repo): JsonResponse
    {
        $id = (int) ($request->route('blogId') ?? $blogId);
        if (!Blog::publishedIn($request->route('lang'))->whereKey($id)->exists()) {
            return $this->errorResponse('NOT_FOUND', 'Blog not found.', 404);
        }

        return $repo->indexPublicFor('blog', $id);
    }
}

