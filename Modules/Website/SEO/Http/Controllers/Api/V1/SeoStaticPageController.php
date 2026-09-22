<?php

namespace Modules\Website\SEO\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\SEO\Http\Requests\Api\V1\UpdateSeoStaticPageRequest;
use Modules\Website\SEO\Repositories\SeoRepo;

class SeoStaticPageController extends BaseApiController
{
    public function index(SeoRepo $repo): JsonResponse
    {
        return $repo->indexStaticPages();
    }

    public function show(Request $request, SeoRepo $repo): JsonResponse
    {
        $slug = (string) $request->route('slug', '');

        return $repo->showStaticPage($slug);
    }

    public function update(UpdateSeoStaticPageRequest $request, SeoRepo $repo): JsonResponse
    {
        $slug = (string) $request->route('slug', '');

        return $repo->updateStaticPage($request, $slug);
    }
}
