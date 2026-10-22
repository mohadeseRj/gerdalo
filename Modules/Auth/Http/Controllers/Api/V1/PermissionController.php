<?php

namespace Modules\Auth\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Auth\Repositories\PermissionRepo;

class PermissionController extends BaseApiController
{
    public function index(Request $request, PermissionRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function show(string $id, PermissionRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->show($validation['id']);
    }
}
