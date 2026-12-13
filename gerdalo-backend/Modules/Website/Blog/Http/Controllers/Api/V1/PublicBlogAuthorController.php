<?php

namespace Modules\Website\Blog\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Blog\Repositories\BlogAuthorRepo;

class PublicBlogAuthorController extends BaseApiController
{
    public function showBySlug(Request $request, string $slug, BlogAuthorRepo $repo): JsonResponse
    {
        $slug = trim(rawurldecode((string) ($request->route('slug') ?? $slug)));

        return $repo->showPublicBySlug($slug);
    }

    public function blogs(Request $request, string $slug, BlogAuthorRepo $repo): JsonResponse
    {
        $slug = trim(rawurldecode((string) ($request->route('slug') ?? $slug)));

        return $repo->blogsBySlug($request, $slug);
    }
}
