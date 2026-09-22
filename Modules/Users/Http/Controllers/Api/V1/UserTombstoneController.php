<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Dashboard\Tombstone\Http\Requests\Api\V1\StoreTombstoneRequest;
use Modules\Dashboard\Tombstone\Http\Requests\Api\V1\UpdateTombstoneRequest;
use Modules\Dashboard\Tombstone\Http\Requests\Api\V1\UploadTombstoneLogoRequest;
use Modules\Dashboard\Tombstone\Repositories\TombstoneRepo;

class UserTombstoneController extends BaseApiController
{
    public function index(Request $request, TombstoneRepo $repo): JsonResponse
    {
        return $repo->indexForUser($request, (int) auth()->id());
    }

    public function store(StoreTombstoneRequest $request, TombstoneRepo $repo): JsonResponse
    {
        return $repo->storeForUser($request, (int) auth()->id());
    }

    public function show(string $id, TombstoneRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->showForUser((int) auth()->id(), $validation['id']);
    }

    public function update(UpdateTombstoneRequest $request, string $id, TombstoneRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->updateForUser($request, (int) auth()->id(), $validation['id']);
    }

    public function destroy(string $id, TombstoneRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->destroyForUser((int) auth()->id(), $validation['id']);
    }

    public function uploadLogo(UploadTombstoneLogoRequest $request, string $id, TombstoneRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->uploadLogoForUser($request, (int) auth()->id(), $validation['id']);
    }

    public function deleteLogo(string $id, TombstoneRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->deleteLogoForUser((int) auth()->id(), $validation['id']);
    }
}
