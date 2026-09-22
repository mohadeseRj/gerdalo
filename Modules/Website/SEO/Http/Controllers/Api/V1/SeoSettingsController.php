<?php

namespace Modules\Website\SEO\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\SEO\Http\Requests\Api\V1\UpdateSeoSettingsRequest;
use Modules\Website\SEO\Http\Requests\Api\V1\UploadFaviconRequest;
use Modules\Website\SEO\Repositories\SeoRepo;

class SeoSettingsController extends BaseApiController
{
    public function show(SeoRepo $repo): JsonResponse
    {
        return $repo->showSettings();
    }

    public function update(UpdateSeoSettingsRequest $request, SeoRepo $repo): JsonResponse
    {
        return $repo->updateSettings($request);
    }

    public function uploadFavicon(UploadFaviconRequest $request, SeoRepo $repo): JsonResponse
    {
        return $repo->uploadFavicon($request);
    }

    public function deleteFavicon(SeoRepo $repo): JsonResponse
    {
        return $repo->deleteFavicon();
    }
}
