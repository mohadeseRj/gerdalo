<?php

namespace Modules\Website\Pages\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Pages\Http\Requests\Api\V1\UpdatePageRequest;
use Modules\Website\Pages\Http\Requests\Api\V1\UploadPagePhotoRequest;
use Modules\Website\Pages\Repositories\PageRepo;

/**
 * Admin API: list pages, show one, update content. Website admin (website_editor) only.
 */
class PageController extends BaseApiController
{
    use ApiResponse;

    public function index(Request $request, PageRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function show(string $id, PageRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->show($validation['id']);
    }

    public function update(UpdatePageRequest $request, string $id, PageRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->update($request, $validation['id']);
    }

    public function uploadPhoto(UploadPagePhotoRequest $request, string $id, PageRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->uploadPhoto($request, $validation['id']);
    }

    public function deletePhoto(string $id, PageRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->deletePhoto($validation['id']);
    }
}
