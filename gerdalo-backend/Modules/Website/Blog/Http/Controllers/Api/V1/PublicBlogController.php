<?php

namespace Modules\Website\Blog\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Blog\Repositories\BlogCategoryRepo;
use Modules\Website\Blog\Repositories\BlogRepo;
use Modules\Website\Blog\Repositories\BlogTagRepo;

/**
 * Public API for normal users: read-only access to published blogs, categories, and tags.
 * No authentication required.
 */
class PublicBlogController extends BaseApiController
{
    public function index(Request $request, BlogRepo $repo): JsonResponse
    {
        return $repo->indexPublic($request);
    }

    /**
     * Show one blog by ID or slug. Returns only published blogs.
     */
    public function show(Request $request, string $idOrSlug, BlogRepo $repo): JsonResponse
    {
        $idOrSlug = $request->route('idOrSlug') ?? $idOrSlug;
        $idOrSlug = trim(rawurldecode((string) $idOrSlug));

        if (is_numeric($idOrSlug)) {
            return $repo->showPublic((int) $idOrSlug, $request->route('lang'));
        }

        return $repo->showPublicBySlug($idOrSlug, $request->route('lang'));
    }

    /**
     * Show one blog by slug (explicit path: .../blog/slug/my-slug). Returns only published blogs.
     */
    public function showBySlug(Request $request, string $slug, BlogRepo $repo): JsonResponse
    {
        $slug = trim(rawurldecode((string) ($request->route('slug') ?? $slug)));

        return $repo->showPublicBySlug($slug, $request->route('lang'));
    }

    public function categories(Request $request, BlogCategoryRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function tags(Request $request, BlogTagRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }
}
