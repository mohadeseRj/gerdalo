<?php

namespace Modules\Website\WebsiteAdmin\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\WebsiteAdmin\Http\Requests\Api\V1\StoreWebsiteAdminRequest;
use Modules\Website\WebsiteAdmin\Http\Requests\Api\V1\UpdateWebsiteAdminRequest;
use Modules\Website\WebsiteAdmin\Repositories\WebsiteAdminRepo;

class WebsiteAdminController extends BaseApiController
{
    public function index(Request $request, WebsiteAdminRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function store(StoreWebsiteAdminRequest $request, WebsiteAdminRepo $repo): JsonResponse
    {
        return $repo->store($request);
    }

    public function show(string $id, WebsiteAdminRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }
        return $repo->show($validation['id']);
    }

    public function update(UpdateWebsiteAdminRequest $request, string $id, WebsiteAdminRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }
        return $repo->update($request, $validation['id']);
    }

    public function destroy(string $id, WebsiteAdminRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }
        return $repo->destroy($validation['id']);
    }
}
