<?php

namespace Modules\Website\Blog\Repositories;

use App\Traits\ApiResponse;
use App\Traits\PaginationResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Modules\Log\Services\LogService;
use Modules\Website\Blog\Models\BlogTag;

class BlogTagRepo
{
    use ApiResponse, PaginationResponse;

    public function __construct(
        protected LogService $logService
    ) {}

    public function index(Request $request): JsonResponse
    {
        try {
            $perPage = $this->getPerPage($request->get('per_page'));
            $search = $request->get('search');

            $query = BlogTag::query();

            if ($search && is_string($search)) {
                $term = '%' . trim($search) . '%';
                $query->where(function ($q) use ($term) {
                    $q->where('name', 'like', $term)
                        ->orWhere('slug', 'like', $term);
                });
            }

            $paginator = $query->orderBy('name')->paginate($perPage);

            return $this->paginatedResponse($paginator, 'SUCCESS', 'Blog tags retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('BlogTag index failed: ' . $e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve blog tags.', 500);
        }
    }

    public function store(Request $request): JsonResponse
    {
        try {
            $slug = $request->filled('slug')
                ? Str::slug($request->slug)
                : $this->uniqueSlug(Str::slug($request->name));

            $tag = BlogTag::create([
                'name' => $request->name,
                'slug' => $slug,
            ]);

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'blog_tag',
                'action' => 'blog_tag.created',
                'description' => 'Blog tag created',
                'subject_type' => 'blog_tag',
                'subject_id' => $tag->id,
                'request_method' => 'POST',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 201,
            ]);

            return $this->successResponse($tag->toArray(), 'BLOG_TAG_CREATED', 'Blog tag created successfully.', 201);
        } catch (\Exception $e) {
            Log::error('BlogTag store failed: ' . $e->getMessage());

            return $this->errorResponse('CREATE_FAILED', 'Failed to create blog tag.', 500);
        }
    }

    public function show(int $id): JsonResponse
    {
        try {
            $tag = BlogTag::find($id);
            if (! $tag) {
                return $this->errorResponse('NOT_FOUND', 'Blog tag not found.', 404);
            }

            return $this->successResponse($tag->toArray(), 'SUCCESS', 'Blog tag retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('BlogTag show failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve blog tag.', 500);
        }
    }

    public function update(Request $request, int $id): JsonResponse
    {
        try {
            $tag = BlogTag::find($id);
            if (! $tag) {
                return $this->errorResponse('NOT_FOUND', 'Blog tag not found.', 404);
            }

            $data = $request->only(['name']);
            if ($request->filled('slug')) {
                $data['slug'] = Str::slug($request->slug);
                if (BlogTag::where('slug', $data['slug'])->where('id', '!=', $id)->exists()) {
                    return $this->errorResponse('SLUG_EXISTS', 'A tag with this slug already exists.', 422);
                }
            } elseif ($request->has('name')) {
                $data['slug'] = $this->uniqueSlug(Str::slug($request->name), $id);
            }

            $tag->update($data);

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'blog_tag',
                'action' => 'blog_tag.updated',
                'description' => 'Blog tag updated',
                'subject_type' => 'blog_tag',
                'subject_id' => $tag->id,
                'request_method' => 'PUT',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse($tag->fresh()->toArray(), 'SUCCESS', 'Blog tag updated successfully.');
        } catch (\Exception $e) {
            Log::error('BlogTag update failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPDATE_FAILED', 'Failed to update blog tag.', 500);
        }
    }

    public function destroy(int $id): JsonResponse
    {
        try {
            $tag = BlogTag::find($id);
            if (! $tag) {
                return $this->errorResponse('NOT_FOUND', 'Blog tag not found.', 404);
            }
            $tag->blogs()->detach();
            $tag->delete();

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'blog_tag',
                'action' => 'blog_tag.deleted',
                'description' => 'Blog tag deleted',
                'subject_type' => 'blog_tag',
                'subject_id' => (int) $id,
                'request_method' => 'DELETE',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse(null, 'BLOG_TAG_DELETED', 'Blog tag deleted successfully.');
        } catch (\Exception $e) {
            Log::error('BlogTag destroy failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('DELETE_FAILED', 'Failed to delete blog tag.', 500);
        }
    }

    protected function uniqueSlug(string $base, ?int $excludeId = null): string
    {
        $slug = $base;
        $q = BlogTag::where('slug', $slug);
        if ($excludeId !== null) {
            $q->where('id', '!=', $excludeId);
        }
        $n = 1;
        while ($q->exists()) {
            $slug = $base . '-' . $n;
            $q = BlogTag::where('slug', $slug);
            if ($excludeId !== null) {
                $q->where('id', '!=', $excludeId);
            }
            $n++;
        }

        return $slug;
    }
}
