<?php

namespace Modules\Website\SEO\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\SEO\Http\Requests\Api\V1\UpdateSeoPatternRequest;
use Modules\Website\SEO\Repositories\SeoRepo;

class SeoPatternController extends BaseApiController
{
    public function index(SeoRepo $repo): JsonResponse
    {
        return $repo->indexPatterns();
    }

    public function show(Request $request, SeoRepo $repo): JsonResponse
    {
        $type = (string) $request->route('type', '');

        return $repo->showPattern($type);
    }

    public function update(UpdateSeoPatternRequest $request, SeoRepo $repo): JsonResponse
    {
        $type = (string) $request->route('type', '');

        return $repo->updatePattern($request, $type);
    }
}
