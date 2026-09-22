<?php

namespace Modules\Website\Pages\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Pages\Repositories\PageRepo;

/**
 * Public API: get page by slug. No authentication required.
 */
class PublicPageController extends BaseApiController
{
    /**
     * Get one page by slug. Frontend requests data by sending the slug.
     */
    public function showBySlug(Request $request, string $slug, PageRepo $repo): JsonResponse
    {
        $slug = trim(rawurldecode((string) ($request->route('slug') ?? $slug)));

        return $repo->getBySlug($slug);
    }
}
