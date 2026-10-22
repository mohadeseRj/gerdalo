<?php

namespace Modules\Auth\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Auth\Http\Requests\Api\V1\StoreRoleRequest;
use Modules\Auth\Http\Requests\Api\V1\UpdateRoleRequest;
use Modules\Auth\Repositories\RoleRepo;

class RoleController extends BaseApiController
{
    public function index(Request $request, RoleRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function store(StoreRoleRequest $request, RoleRepo $repo): JsonResponse
    {
        return $repo->store($request);
    }

    public function show(string $id, RoleRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->show($validation['id']);
    }

    public function update(UpdateRoleRequest $request, string $id, RoleRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->update($request, $validation['id']);
    }

    public function destroy(string $id, RoleRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->destroy($validation['id']);
    }
}
