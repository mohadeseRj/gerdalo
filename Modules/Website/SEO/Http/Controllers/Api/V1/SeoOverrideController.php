<?php

namespace Modules\Website\SEO\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\SEO\Http\Requests\Api\V1\SaveSeoOverrideRequest;
use Modules\Website\SEO\Repositories\SeoRepo;

class SeoOverrideController extends BaseApiController
{
    public function show(Request $request, SeoRepo $repo): JsonResponse
    {
        $entityType = (string) $request->route('entityType', '');
        $id = $this->validateEntityId($request->route('entityId'));
        if ($id instanceof JsonResponse) {
            return $id;
        }

        return $repo->showOverride($entityType, $id);
    }

    public function update(SaveSeoOverrideRequest $request, SeoRepo $repo): JsonResponse
    {
        $entityType = (string) $request->route('entityType', '');
        $id = $this->validateEntityId($request->route('entityId'));
        if ($id instanceof JsonResponse) {
            return $id;
        }

        return $repo->saveOverride($request, $entityType, $id);
    }

    public function destroy(Request $request, SeoRepo $repo): JsonResponse
    {
        $entityType = (string) $request->route('entityType', '');
        $id = $this->validateEntityId($request->route('entityId'));
        if ($id instanceof JsonResponse) {
            return $id;
        }

        return $repo->deleteOverride($entityType, $id);
    }

    private function validateEntityId(mixed $entityId): int|JsonResponse
    {
        $entityId = $entityId === null ? '' : trim((string) $entityId);
        if ($entityId === '' || ! is_numeric($entityId)) {
            return response()->json([
                'success' => false,
                'code' => 'INVALID_ID',
                'message' => 'Invalid entity ID.',
            ], 400);
        }
        $intVal = (int) $entityId;
        if ($intVal < 1) {
            return response()->json([
                'success' => false,
                'code' => 'INVALID_ID',
                'message' => 'Invalid entity ID.',
            ], 400);
        }

        return $intVal;
    }
}
