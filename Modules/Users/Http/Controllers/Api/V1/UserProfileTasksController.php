<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Modules\Users\Http\Requests\UpdateProfileTaskStatusRequest;
use Modules\Users\Repositories\UserProfileTasksRepo;

class UserProfileTasksController extends BaseApiController
{
    /**
     * Get the authenticated user's profile tasks list (Tasks List tab).
     * Returns tasks from ongoing projects where the user is Team Captain and the task is assigned to the user's counterparty.
     */
    public function index(UserProfileTasksRepo $repo): JsonResponse
    {
        return $repo->getTasksForProfile();
    }

    /**
     * Update the status of a task in the user's profile tasks list.
     * Only tasks that appear in the user's list can be updated.
     */
    public function updateStatus(UpdateProfileTaskStatusRequest $request, int|string $taskId, UserProfileTasksRepo $repo): JsonResponse
    {
        return $repo->updateTaskStatus($request, (int) $taskId);
    }
}
