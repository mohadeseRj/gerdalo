<?php

namespace Modules\Log\Repositories;

use App\Traits\ApiResponse;
use App\Traits\PaginationResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Log\Models\LogEntry;
use Modules\Log\Services\LogResolutionService;

class LogRepo
{
    use ApiResponse, PaginationResponse;

    public function __construct(
        protected LogResolutionService $resolutionService
    ) {}

    /**
     * List log entries with filters: actor_id, subject_type, subject_id, category, action, from_date, to_date, status, user_type.
     * Resolves FK IDs to names in readable_changes (one query per entity type per page).
     */
    public function index(Request $request): JsonResponse
    {
        try {
            $perPage = $this->getPerPage($request->get('per_page'), 15, 100);
            $query = LogEntry::query()->orderBy('created_at', 'desc');

            if ($request->filled('actor_id')) {
                $query->where('actor_id', (int) $request->actor_id);
            }
            if ($request->filled('subject_type')) {
                $query->where('subject_type', $request->subject_type);
            }
            if ($request->filled('subject_id')) {
                $query->where('subject_id', (int) $request->subject_id);
            }
            if ($request->filled('category')) {
                $query->where('category', $request->category);
            }
            if ($request->filled('action')) {
                $query->where('action', $request->action);
            }
            if ($request->filled('from_date')) {
                $query->where('created_at', '>=', $request->from_date);
            }
            if ($request->filled('to_date')) {
                $query->where('created_at', '<=', $request->to_date . ' 23:59:59');
            }
            if ($request->filled('status')) {
                $query->where('status', $request->status);
            }
            if ($request->filled('user_type')) {
                $query->where('user_type', $request->user_type);
            }

            $logs = $query->with(['actor:id,first_name,last_name,email', 'subject'])->paginate($perPage);
            $collection = $logs->getCollection();
            $resolutionMaps = $this->resolutionService->getResolutionMaps($collection);
            $collection->each(fn (LogEntry $log) => $log->setResolutionMaps($resolutionMaps));
            return $this->paginatedResponse($logs, 'SUCCESS', 'Logs retrieved successfully');
        } catch (\Exception $e) {
            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve logs: ' . $e->getMessage(), 500);
        }
    }
}
