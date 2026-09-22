<?php

namespace Modules\Users\Repositories;

use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Carbon\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Modules\Dashboard\Projects\Models\Project;
use Modules\Dashboard\Projects\Models\ProjectTask;
use Modules\Users\Models\User;

class UserProfileTasksRepo
{
    use ApiResponse;

    /**
     * Get tasks list for the authenticated user's profile (Tasks List tab).
     *
     * Logic:
     * 1. Projects where the user has Team Captain role (project_members.member_types contains 'Team Captain'), ongoing only.
     * 2. Tasks in those projects assigned to the user's counterparty (assigned_counterparty_id in user's counterparties).
     * 3. Due date from project_tasks.due_date (populated from project timeline Tab 5).
     * 4. Status from project_tasks.status (shared across team members), default "To do".
     */
    public function getTasksForProfile(): JsonResponse
    {
        try {
            $user = Auth::guard('api')->user();
            if (! $user) {
                return $this->errorResponse('UNAUTHENTICATED', 'Unauthenticated.', 401);
            }

            $user = User::with(['adminCounterparties:id', 'activeCounterparties:id'])
                ->find($user->id);

            $counterpartyIds = $user->adminCounterparties->pluck('id')
                ->merge($user->activeCounterparties->pluck('id'))
                ->unique()
                ->values()
                ->all();

            if (empty($counterpartyIds)) {
                return $this->successResponse(
                    [],
                    'SUCCESS',
                    'No counterparty linked to your account. Tasks appear only when assigned to your counterparty in a project.'
                );
            }

            $projectIds = DB::table('project_members')
                ->where('user_id', $user->id)
                ->where('is_active', true)
                ->whereJsonContains('member_types', 'Team Captain')
                ->pluck('project_id');

            if ($projectIds->isEmpty()) {
                return $this->successResponse(
                    [],
                    'SUCCESS',
                    'You are not a Team Captain in any project. This list shows tasks assigned to your counterparty in projects where you are Team Captain.'
                );
            }

            $ongoingProjectIds = Project::whereIn('id', $projectIds)
                ->listedAsOngoing()
                ->pluck('id');

            $tasks = ProjectTask::query()
                ->select([
                    'project_tasks.id as task_id',
                    'project_tasks.project_id',
                    'project_tasks.task_name',
                    'project_tasks.duration_weeks',
                    'projects.name as project_name',
                    'projects.created_at as project_created_at',
                    DB::raw("COALESCE(project_tasks.status, 'To do') as status"),
                ])
                ->join('projects', 'projects.id', '=', 'project_tasks.project_id')
                ->whereIn('project_tasks.project_id', $ongoingProjectIds)
                ->whereIn('project_tasks.assigned_counterparty_id', $counterpartyIds)
                ->whereNotNull('project_tasks.assigned_counterparty_id')
                ->orderBy(DB::raw('DATE_ADD(projects.created_at, INTERVAL (COALESCE(project_tasks.duration_weeks, 0) * 7) DAY)'))
                ->orderBy('projects.name')
                ->orderBy('project_tasks.id')
                ->get();

            $rows = $tasks->map(function ($row) {
                $dueDate = self::calculateTaskDueDate($row->project_created_at, $row->duration_weeks);

                return [
                    'task_id' => $row->task_id,
                    'ongoing_project' => $row->project_name,
                    'task' => $row->task_name,
                    'due_date' => $dueDate,
                    'status' => $row->status,
                ];
            });

            $payload = $rows->values()->all();
            $message = 'Tasks retrieved successfully.';
            if (count($payload) === 0) {
                $message = 'No tasks are assigned to your counterparty yet. In the project (Tasks / Timeline), assign your counterparty to tasks; they will then appear here.';
            }

            return $this->successResponse($payload, 'SUCCESS', $message);
        } catch (\Exception $e) {
            Log::error('Profile tasks list failed', [
                'user_id' => Auth::id(),
                'error' => $e->getMessage(),
            ]);

            return $this->errorResponse('TASKS_RETRIEVAL_FAILED', 'Failed to retrieve tasks.', 500);
        }
    }

    /**
     * Calculate task due date from project start (created_at) + task duration in weeks.
     */
    private static function calculateTaskDueDate($projectCreatedAt, $durationWeeks): ?string
    {
        if ($projectCreatedAt === null) {
            return null;
        }
        $start = Carbon::parse($projectCreatedAt);
        $weeks = $durationWeeks !== null ? (float) $durationWeeks : 0;

        return $start->copy()->addWeeks($weeks)->format('Y-m-d');
    }

    /**
     * Update the status of a task in the user's profile tasks list.
     * Allowed only for tasks that appear in the user's list (Team Captain + task assigned to user's counterparty).
     */
    public function updateTaskStatus(Request $request, int|string $projectTaskId): JsonResponse
    {
        try {
            $projectTaskId = (int) $projectTaskId;
            $user = Auth::guard('api')->user();
            if (! $user) {
                return $this->errorResponse('UNAUTHENTICATED', 'Unauthenticated.', 401);
            }

            $status = $request->input('status');
            if (! in_array($status, ProjectTask::STATUSES, true)) {
                return $this->errorResponse('INVALID_STATUS', 'Status must be one of: To do, In progress, Done.', 400);
            }

            $user = User::with(['adminCounterparties:id', 'activeCounterparties:id'])->find($user->id);
            $counterpartyIds = $user->adminCounterparties->pluck('id')
                ->merge($user->activeCounterparties->pluck('id'))
                ->unique()
                ->values()
                ->all();

            if (empty($counterpartyIds)) {
                return $this->errorResponse('ACCESS_DENIED', 'You do not have access to update this task.', 403);
            }

            $projectIds = DB::table('project_members')
                ->where('user_id', $user->id)
                ->where('is_active', true)
                ->whereJsonContains('member_types', 'Team Captain')
                ->pluck('project_id');

            $ongoingProjectIds = Project::whereIn('id', $projectIds)->listedAsOngoing()->pluck('id');

            $task = ProjectTask::with('project')
                ->where('id', $projectTaskId)
                ->whereIn('project_id', $ongoingProjectIds)
                ->whereIn('assigned_counterparty_id', $counterpartyIds)
                ->first();

            if (! $task) {
                return $this->errorResponse('TASK_NOT_FOUND', 'Task not found or you do not have access to update it.', 404);
            }

            $task->update(['status' => $status]);

            Log::info('Profile task status updated', [
                'user_id' => $user->id,
                'project_task_id' => $projectTaskId,
                'status' => $status,
            ]);

            $dueDate = self::calculateTaskDueDate(
                $task->project->created_at,
                $task->duration_weeks
            );
            $row = (object) [
                'task_id' => $task->id,
                'ongoing_project' => $task->project->name,
                'task' => $task->task_name,
                'due_date' => $dueDate,
                'status' => $status,
            ];

            return $this->successResponse(
                [
                    'task_id' => $row->task_id,
                    'ongoing_project' => $row->ongoing_project,
                    'task' => $row->task,
                    'due_date' => $row->due_date,
                    'status' => $row->status,
                ],
                'STATUS_UPDATED',
                'Task status updated successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Profile task status update failed', [
                'user_id' => Auth::id(),
                'project_task_id' => $projectTaskId,
                'error' => $e->getMessage(),
            ]);

            return $this->errorResponse('STATUS_UPDATE_FAILED', 'Failed to update task status.', 500);
        }
    }
}
