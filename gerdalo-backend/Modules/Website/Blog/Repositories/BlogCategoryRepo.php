<?php

namespace Modules\Website\Blog\Repositories;

use App\Traits\ApiResponse;
use App\Traits\PaginationResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Modules\Log\Services\LogService;
use Modules\Website\Blog\Models\BlogCategory;

class BlogCategoryRepo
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

            $query = BlogCategory::query()->withCount(['blogs' => function ($q) {
                $q->published();
            }]);

            if ($search && is_string($search)) {
                $term = '%' . trim($search) . '%';
                $query->where(function ($q) use ($term) {
                    $q->where('name', 'like', $term)
                        ->orWhere('slug', 'like', $term)
                        ->orWhere('description', 'like', $term);
                });
            }

            $paginator = $query->orderBy('name')->paginate($perPage);
            $paginator->getCollection()->transform(function (BlogCategory $category) {
                $arr = $category->toArray();
                $arr['blogs_count'] = (int) ($category->blogs_count ?? 0);

                return $arr;
            });

            return $this->paginatedResponse($paginator, 'SUCCESS', 'Blog categories retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('BlogCategory index failed: ' . $e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve blog categories.', 500);
        }
    }

    public function store(Request $request): JsonResponse
    {
        try {
            $slug = $request->filled('slug')
                ? Str::slug($request->slug)
                : $this->uniqueSlug(Str::slug($request->name));

            $category = BlogCategory::create([
                'name' => $request->name,
                'slug' => $slug,
                'description' => $request->description,
            ]);

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'blog_category',
                'action' => 'blog_category.created',
                'description' => 'Blog category created',
                'subject_type' => 'blog_category',
                'subject_id' => $category->id,
                'request_method' => 'POST',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 201,
            ]);

            return $this->successResponse($category->toArray(), 'BLOG_CATEGORY_CREATED', 'Blog category created successfully.', 201);
        } catch (\Exception $e) {
            Log::error('BlogCategory store failed: ' . $e->getMessage());

            return $this->errorResponse('CREATE_FAILED', 'Failed to create blog category.', 500);
        }
    }

    public function show(int $id): JsonResponse
    {
        try {
            $category = BlogCategory::find($id);
            if (! $category) {
                return $this->errorResponse('NOT_FOUND', 'Blog category not found.', 404);
            }

            return $this->successResponse($category->toArray(), 'SUCCESS', 'Blog category retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('BlogCategory show failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve blog category.', 500);
        }
    }

    public function update(Request $request, int $id): JsonResponse
    {
        try {
            $category = BlogCategory::find($id);
            if (! $category) {
                return $this->errorResponse('NOT_FOUND', 'Blog category not found.', 404);
            }

            $data = $request->only(['name', 'description']);
            if ($request->filled('slug')) {
                $data['slug'] = Str::slug($request->slug);
                if (BlogCategory::where('slug', $data['slug'])->where('id', '!=', $id)->exists()) {
                    return $this->errorResponse('SLUG_EXISTS', 'A category with this slug already exists.', 422);
                }
            } elseif ($request->has('name')) {
                $data['slug'] = $this->uniqueSlug(Str::slug($request->name), $id);
            }

            \Illuminate\Support\Facades\DB::transaction(function () use ($category, $data) {
                $old = $category->slug;
                $category->update($data);
                if ($old !== $category->slug) {
                    foreach (['', '/en'] as $prefix) {
                        $path = $prefix.'/blog/category/';
                        \App\Services\LocalizedRedirect::move($path.$old, $path.$category->slug);
                    }
                }
            });

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'blog_category',
                'action' => 'blog_category.updated',
                'description' => 'Blog category updated',
                'subject_type' => 'blog_category',
                'subject_id' => $category->id,
                'request_method' => 'PUT',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse($category->fresh()->toArray(), 'SUCCESS', 'Blog category updated successfully.');
        } catch (\Exception $e) {
            Log::error('BlogCategory update failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPDATE_FAILED', 'Failed to update blog category.', 500);
        }
    }

    public function destroy(int $id): JsonResponse
    {
        try {
            $category = BlogCategory::find($id);
            if (! $category) {
                return $this->errorResponse('NOT_FOUND', 'Blog category not found.', 404);
            }
            if ($category->blogs()->exists()) {
                return $this->errorResponse('CATEGORY_IN_USE', 'Cannot delete category that has blogs.', 422);
            }
            $category->delete();

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'blog_category',
                'action' => 'blog_category.deleted',
                'description' => 'Blog category deleted',
                'subject_type' => 'blog_category',
                'subject_id' => (int) $id,
                'request_method' => 'DELETE',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse(null, 'BLOG_CATEGORY_DELETED', 'Blog category deleted successfully.');
        } catch (\Exception $e) {
            Log::error('BlogCategory destroy failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('DELETE_FAILED', 'Failed to delete blog category.', 500);
        }
    }

    protected function uniqueSlug(string $base, ?int $excludeId = null): string
    {
        $slug = $base;
        $q = BlogCategory::where('slug', $slug);
        if ($excludeId !== null) {
            $q->where('id', '!=', $excludeId);
        }
        $n = 1;
        while ($q->exists()) {
            $slug = $base . '-' . $n;
            $q = BlogCategory::where('slug', $slug);
            if ($excludeId !== null) {
                $q->where('id', '!=', $excludeId);
            }
            $n++;
        }

        return $slug;
    }
}
