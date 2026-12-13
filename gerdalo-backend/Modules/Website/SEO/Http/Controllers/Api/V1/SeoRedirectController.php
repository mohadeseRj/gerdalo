<?php

namespace Modules\Website\SEO\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\SEO\Http\Requests\Api\V1\StoreSeoRedirectRequest;
use Modules\Website\SEO\Http\Requests\Api\V1\UpdateSeoRedirectRequest;
use Modules\Website\SEO\Repositories\SeoRepo;

class SeoRedirectController extends BaseApiController
{
    public function index(SeoRepo $repo): JsonResponse
    {
        return $repo->indexRedirects();
    }

    public function store(StoreSeoRedirectRequest $request, SeoRepo $repo): JsonResponse
    {
        return $repo->storeRedirect($request);
    }

    public function show(string $id, SeoRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->showRedirect($validation['id']);
    }

    public function update(UpdateSeoRedirectRequest $request, string $id, SeoRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->updateRedirect($request, $validation['id']);
    }

    public function destroy(string $id, SeoRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->destroyRedirect($validation['id']);
    }
}
