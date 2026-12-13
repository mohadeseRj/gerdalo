<?php

namespace Modules\Log\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Log\Repositories\LogRepo;
use Modules\Log\Services\LogActionList;

class LogController extends BaseApiController
{
    use ApiResponse;

    /**
     * List logs with filters: actor_id, subject_type, subject_id, category, action, from_date, to_date, status, user_type, per_page.
     */
    public function index(Request $request, LogRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    /**
     * Return all log filter options with display labels (categories, actions, statuses, user_types, subject_types).
     * Use for building filter dropdowns and showing human-readable labels in the UI.
     */
    public function actionList(): JsonResponse
    {
        return $this->successResponse(LogActionList::forApi(), 'SUCCESS', 'Log action list retrieved successfully');
    }
}
