<?php

namespace Modules\Website\Blog\Repositories;

use App\Traits\ApiResponse;
use App\Traits\PaginationResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Modules\Log\Services\LogService;
use Modules\Website\Blog\Models\Faq;

class FaqRepo
{
    use ApiResponse, PaginationResponse;

    public function __construct(protected LogService $logService)
    {
    }

    /**
     * Admin listing with filters and pagination.
     */
    public function index(Request $request): JsonResponse
    {
        try {
            $perPage = $this->getPerPage($request->get('per_page'));
            $type = $request->get('type');
            $entityId = $request->get('entity_id');
            $isActive = $request->query('is_active');
            $search = $request->get('search');

            $query = Faq::query();

            if ($type) {
                $query->where('type', $type);
            }
            if ($entityId !== null && $entityId !== '') {
                $query->where('entity_id', (int) $entityId);
            }
            if ($isActive !== null && $isActive !== '') {
                $query->where('is_active', (int) $isActive === 1);
            }
            if ($search) {
                $term = '%' . trim($search) . '%';
                $query->where(function ($q) use ($term) {
                    $q->where('title', 'like', $term)
                        ->orWhere('body', 'like', $term);
                });
            }

            $query->orderByRaw('COALESCE(sort_order, 999999), id');

            $paginator = $query->paginate($perPage);

            return $this->paginatedResponse($paginator, 'SUCCESS', 'FAQs retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('FAQ index failed: ' . $e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve FAQs.', 500);
        }
    }

    /**
     * Public listing for a given type and entity (e.g. FAQs for a blog).
     */
    public function indexPublicFor(string $type, int $entityId): JsonResponse
    {
        try {
            return $this->successResponse(self::publicItems($type, $entityId), 'SUCCESS', 'FAQs retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('FAQ indexPublicFor failed: ' . $e->getMessage(), [
                'type' => $type,
                'entity_id' => $entityId,
            ]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve FAQs.', 500);
        }
    }

    public static function publicItems(string $type, int $entityId): array
    {
        return Faq::active()->forType($type)->forEntity($entityId)
            ->orderByRaw('COALESCE(sort_order, 999999), id')
            ->get(['id', 'title', 'body', 'sort_order'])->toArray();
    }

    public function store(Request $request): JsonResponse
    {
        try {
            $faq = Faq::create([
                'type' => $request->type,
                'entity_id' => $request->entity_id,
                'title' => $request->title,
                'body' => $request->body,
                'is_active' => $request->has('is_active') ? (bool) $request->is_active : true,
                'sort_order' => $request->sort_order,
            ]);

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'faq',
                'action' => 'faq.created',
                'description' => 'FAQ created',
                'subject_type' => 'faq',
                'subject_id' => $faq->id,
                'request_method' => 'POST',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 201,
            ]);

            return $this->successResponse($faq->toArray(), 'FAQ_CREATED', 'FAQ created successfully.', 201);
        } catch (\Exception $e) {
            Log::error('FAQ store failed: ' . $e->getMessage());

            return $this->errorResponse('CREATE_FAILED', 'Failed to create FAQ.', 500);
        }
    }

    public function show(int $id): JsonResponse
    {
        try {
            $faq = Faq::find($id);
            if (! $faq) {
                return $this->errorResponse('NOT_FOUND', 'FAQ not found.', 404);
            }

            return $this->successResponse($faq->toArray(), 'SUCCESS', 'FAQ retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('FAQ show failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve FAQ.', 500);
        }
    }

    public function update(Request $request, int $id): JsonResponse
    {
        try {
            $faq = Faq::find($id);
            if (! $faq) {
                return $this->errorResponse('NOT_FOUND', 'FAQ not found.', 404);
            }

            $faq->update([
                'type' => $request->filled('type') ? $request->type : $faq->type,
                'entity_id' => $request->has('entity_id') ? $request->entity_id : $faq->entity_id,
                'title' => $request->has('title') ? $request->title : $faq->title,
                'body' => $request->has('body') ? $request->body : $faq->body,
                'is_active' => $request->has('is_active') ? (bool) $request->is_active : $faq->is_active,
                'sort_order' => $request->has('sort_order') ? $request->sort_order : $faq->sort_order,
            ]);

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'faq',
                'action' => 'faq.updated',
                'description' => 'FAQ updated',
                'subject_type' => 'faq',
                'subject_id' => $faq->id,
                'request_method' => 'PUT',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse($faq->toArray(), 'SUCCESS', 'FAQ updated successfully.');
        } catch (\Exception $e) {
            Log::error('FAQ update failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPDATE_FAILED', 'Failed to update FAQ.', 500);
        }
    }

    public function destroy(int $id): JsonResponse
    {
        try {
            $faq = Faq::find($id);
            if (! $faq) {
                return $this->errorResponse('NOT_FOUND', 'FAQ not found.', 404);
            }

            $faq->delete();

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'faq',
                'action' => 'faq.deleted',
                'description' => 'FAQ deleted',
                'subject_type' => 'faq',
                'subject_id' => $id,
                'request_method' => 'DELETE',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse(null, 'FAQ_DELETED', 'FAQ deleted successfully.');
        } catch (\Exception $e) {
            Log::error('FAQ destroy failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('DELETE_FAILED', 'Failed to delete FAQ.', 500);
        }
    }
}

