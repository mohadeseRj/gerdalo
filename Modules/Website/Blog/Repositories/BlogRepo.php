<?php

namespace Modules\Website\Blog\Repositories;

use App\Traits\ApiResponse;
use App\Services\ContentLocale;
use App\Traits\PaginationResponse;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Log\Services\LogService;
use Modules\Catalog\Services\ProductOffer;
use Modules\Media\Models\Media;
use Modules\Media\Services\ImageProcessingService;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Support\BlogLinkCounter;
use Modules\Website\Blog\Support\BlogContent;
use Modules\Website\Blog\Support\BlogRedirect;
use Modules\Website\SEO\Models\SeoOverride;
use Modules\Website\SEO\Models\SeoPattern;

class BlogRepo
{
    use ApiResponse, PaginationResponse;

    protected ImageProcessingService $imageService;

    protected LogService $logService;

    public function __construct(ImageProcessingService $imageService, LogService $logService)
    {
        $this->imageService = $imageService;
        $this->logService = $logService;
    }

    public function index(Request $request): JsonResponse
    {
        try {
            $perPage = $this->getPerPage($request->get('per_page'));
            $search = $request->get('search');
            $categoryId = $request->get('category_id');
            $tagIds = $request->get('tag_ids');
            $status = $request->get('status');
            if (is_string($tagIds)) {
                $tagIds = array_filter(array_map('intval', explode(',', $tagIds)));
            } elseif (! is_array($tagIds)) {
                $tagIds = [];
            }

            $query = Blog::with(['photo', 'category', 'tags', 'author.photo']);

            if ($search && is_string($search)) {
                $term = '%' . trim($search) . '%';
                $query->where(function ($q) use ($term) {
                    $q->where('title', 'like', $term)
                        ->orWhere('slug', 'like', $term)
                        ->orWhere('summary', 'like', $term);
                });
            }
            if ($categoryId) {
                $query->where('blog_category_id', (int) $categoryId);
            }
            if (! empty($tagIds)) {
                $query->whereHas('tags', function ($q) use ($tagIds) {
                    $q->whereIn('blog_tags.id', $tagIds);
                });
            }
            if ($status && is_string($status)) {
                $this->applyStatusFilter($query, $status);
            }

            $paginator = $query->orderByDesc('published_at')->orderByDesc('id')->paginate($perPage);
            $paginator->getCollection()->transform(fn (Blog $blog) => $this->formatBlogForApi($blog));

            $now = now();
            $publishedCount = Blog::whereNotNull('published_at')->where('published_at', '<=', $now)->count();
            $allCount = Blog::count();

            return $this->paginatedResponse($paginator, 'SUCCESS', 'Blogs retrieved successfully.', 200, [
                'all_count' => $allCount,
                'published_count' => $publishedCount,
                'draft_count' => max(0, $allCount - $publishedCount),
            ]);
        } catch (\Exception $e) {
            Log::error('Blog index failed: ' . $e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve blogs.', 500);
        }
    }

    /**
     * Public API: list only published blogs. Same filters as index.
     */
    public function indexPublic(Request $request): JsonResponse
    {
        try {
            $perPage = $this->getPerPage($request->get('per_page'));
            $search = $request->get('search');
            $categoryId = $request->get('category_id');
            $tagIds = $request->get('tag_ids');
            if (is_string($tagIds)) {
                $tagIds = array_filter(array_map('intval', explode(',', $tagIds)));
            } elseif (! is_array($tagIds)) {
                $tagIds = [];
            }

            $query = Blog::publishedIn($request->route('lang'))
                ->with(['photo', 'category', 'tags', 'relatedBlogs.photo', 'author.photo'])
                ->withCount(['comments as approved_comments_count' => function ($q) {
                    $q->where('status', \Modules\Website\Blog\Models\BlogComment::STATUS_APPROVED);
                }]);

            if ($search && is_string($search)) {
                $term = '%' . trim($search) . '%';
                $query->where(function ($q) use ($term) {
                    $q->where('title', 'like', $term)
                        ->orWhere('slug', 'like', $term)
                        ->orWhere('summary', 'like', $term);
                });
            }
            if ($categoryId) {
                $query->where('blog_category_id', (int) $categoryId);
            }
            $authorId = $request->get('author_id');
            if ($authorId) {
                $query->where('author_id', (int) $authorId);
            }
            if ($request->boolean('indexable')) {
                $defaultIndexable = SeoPattern::where('type', SeoPattern::TYPE_BLOG_POST)
                    ->value('is_indexable') ?? true;
                $overrides = SeoOverride::where('entity_type', SeoOverride::ENTITY_BLOG_POST);
                $overrides->where('is_indexable', !$defaultIndexable)->select('entity_id');
                if ($defaultIndexable) {
                    $query->whereNotIn('blogs.id', $overrides);
                } else {
                    $query->whereIn('blogs.id', $overrides);
                }
            }
            if (! empty($tagIds)) {
                $query->whereHas('tags', function ($q) use ($tagIds) {
                    $q->whereIn('blog_tags.id', $tagIds);
                });
            }

            $paginator = $query->orderByDesc('published_at')->orderByDesc('id')->paginate($perPage);
            $paginator->getCollection()->transform(fn (Blog $blog) => $this->formatBlogForApi($blog, true));

            return $this->paginatedResponse($paginator, 'SUCCESS', 'Blogs retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('Blog indexPublic failed: ' . $e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve blogs.', 500);
        }
    }

    /**
     * Public API: show one published blog by ID. Returns 404 if not found or not published.
     */
    public function showPublic(int $id, string $locale): JsonResponse
    {
        try {
            $blog = Blog::publishedIn($locale)
                ->with(['photo', 'category', 'tags', 'relatedBlogs.photo', 'author.photo'])
                ->withCount(['comments as approved_comments_count' => function ($q) {
                    $q->where('status', \Modules\Website\Blog\Models\BlogComment::STATUS_APPROVED);
                }])
                ->find($id);
            if (! $blog) {
                return $this->errorResponse('NOT_FOUND', 'Blog not found.', 404);
            }

            return $this->successResponse($this->formatPublicDetail($blog), 'SUCCESS', 'Blog retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('Blog showPublic failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve blog.', 500);
        }
    }

    /**
     * Public API: show one published blog by slug. Returns 404 if not found or not published.
     */
    public function showPublicBySlug(string $slug, string $locale): JsonResponse
    {
        try {
            $slug = trim(rawurldecode($slug));
            $blog = Blog::publishedIn($locale)
                ->with(['photo', 'category', 'tags', 'relatedBlogs.photo', 'author.photo'])
                ->withCount(['comments as approved_comments_count' => function ($q) {
                    $q->where('status', \Modules\Website\Blog\Models\BlogComment::STATUS_APPROVED);
                }])
                ->where('slug', $slug)
                ->first();
            if (! $blog) {
                return $this->errorResponse('NOT_FOUND', 'Blog not found.', 404);
            }

            return $this->successResponse($this->formatPublicDetail($blog), 'SUCCESS', 'Blog retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('Blog showPublicBySlug failed: ' . $e->getMessage(), ['slug' => $slug]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve blog.', 500);
        }
    }

    public function store(Request $request): JsonResponse
    {
        try {
            $source = $request->filled('slug') ? (string) $request->slug : (string) $request->title;
            $slug = $this->uniqueBlogSlug($this->makeBlogSlug($source));

            DB::beginTransaction();
            try {
                $blog = Blog::create([
                    'title' => $request->title,
                    'locale' => $request->validated('locale', 'fa'),
                    'slug' => $slug,
                    'summary' => $request->summary,
                    'blog_category_id' => (int) $request->blog_category_id,
                    'author_id' => $request->filled('author_id') ? (int) $request->author_id : null,
                    'published_at' => $request->filled('published_at') ? $request->published_at : null,
                    'body' => BlogContent::render($request->body)['html'],
                ]);

                if ($request->hasFile('photo')) {
                    $photoError = $this->uploadPhotoFile($request->file('photo'), $blog);
                    if ($photoError !== null) {
                        DB::rollBack();
                        return $photoError;
                    }
                } elseif ($request->filled('photo_id')) {
                    $photoError = $this->setPhotoFromMediaId((int) $request->photo_id, $blog);
                    if ($photoError !== null) {
                        DB::rollBack();
                        return $photoError;
                    }
                }

                if ($request->has('blog_tag_ids') && is_array($request->blog_tag_ids)) {
                    $blog->tags()->sync(array_filter(array_map('intval', $request->blog_tag_ids)));
                }

                if ($request->has('related_blog_ids') && is_array($request->related_blog_ids)) {
                    $blog->relatedBlogs()->sync($this->publishedRelatedIds($request->related_blog_ids, $blog->id));
                }

                $this->syncProducts($blog, $request);
                $this->auditPublication($request, $blog, null);
                DB::commit();
                $blog->load(['photo', 'category', 'tags', 'relatedBlogs.photo', 'author.photo']);

                $this->logService->log([
                    'type' => 'entity_change',
                    'category' => 'blog',
                    'action' => 'blog.created',
                    'description' => 'Blog post created',
                    'subject_type' => 'blog',
                    'subject_id' => $blog->id,
                    'request_method' => 'POST',
                    'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                    'ip' => request()?->ip(),
                    'user_agent' => request()?->userAgent(),
                    'status' => 'success',
                    'http_status' => 201,
                ]);

                return $this->successResponse($this->formatBlogForApi($blog) + ['product_ids' => $this->productIds($blog)], 'BLOG_CREATED', 'Blog created successfully.', 201);
            } catch (\Exception $e) {
                DB::rollBack();
                throw $e;
            }
        } catch (UniqueConstraintViolationException $e) {
            Log::error('Blog store failed: ' . $e->getMessage());

            return $this->errorResponse('SLUG_EXISTS', 'A blog with this slug already exists.', 422);
        } catch (\Exception $e) {
            Log::error('Blog store failed: ' . $e->getMessage());

            return $this->errorResponse('CREATE_FAILED', 'Failed to create blog.', 500);
        }
    }

    public function show(int $id): JsonResponse
    {
        try {
            $blog = Blog::with(['photo', 'category', 'tags', 'relatedBlogs.photo', 'author.photo'])->find($id);
            if (! $blog) {
                return $this->errorResponse('NOT_FOUND', 'Blog not found.', 404);
            }

            return $this->successResponse($this->formatBlogForApi($blog) + ['product_ids' => $this->productIds($blog)], 'SUCCESS', 'Blog retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('Blog show failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve blog.', 500);
        }
    }

    public function update(Request $request, int $id): JsonResponse
    {
        try {
            DB::beginTransaction();
            try {
                $blog = Blog::lockForUpdate()->find($id);
                if (!$blog) {
                    DB::rollBack();
                    return $this->errorResponse('NOT_FOUND', 'Blog not found.', 404);
                }
                $slug = $blog->slug;
                if ($request->filled('slug')) {
                    $slug = $this->makeBlogSlug((string) $request->slug);
                    if ($this->slugExists($slug, $id)) {
                        DB::rollBack();
                        return $this->errorResponse('SLUG_EXISTS', 'A blog with this slug already exists.', 422);
                    }
                } elseif ($request->filled('title')) {
                    $slug = $this->uniqueBlogSlug($this->makeBlogSlug((string) $request->title), $id);
                }
                $before = $blog->published_at;
                $oldPath = BlogRedirect::path($blog);
                $newPublication = $request->input('published_at');
                $publicationChanged = $request->has('published_at') && (
                    $newPublication === null ? $before !== null : !$before?->eq(\Illuminate\Support\Carbon::parse($newPublication))
                );
                if ($publicationChanged && !$request->user()->can('blog.posts.publish')) {
                    DB::rollBack();
                    return $this->errorResponse('FORBIDDEN', 'You cannot change blog publication.', 403);
                }
                $blog->update([
                    'title' => $request->filled('title') ? $request->title : $blog->title,
                    'locale' => $request->validated('locale', $blog->locale),
                    'slug' => $slug,
                    'summary' => $request->has('summary') ? $request->summary : $blog->summary,
                    'blog_category_id' => $request->filled('blog_category_id') ? (int) $request->blog_category_id : $blog->blog_category_id,
                    'author_id' => $request->has('author_id')
                        ? ($request->author_id !== null && $request->author_id !== '' ? (int) $request->author_id : null)
                        : $blog->author_id,
                    'published_at' => $request->has('published_at') ? $request->published_at : $blog->published_at,
                    'body' => $request->has('body') ? BlogContent::render($request->body)['html'] : $blog->body,
                ]);

                if ($request->hasFile('photo')) {
                    $photoError = $this->uploadPhotoFile($request->file('photo'), $blog);
                    if ($photoError !== null) {
                        DB::rollBack();
                        return $photoError;
                    }
                } elseif ($request->has('photo_id')) {
                    if ($request->filled('photo_id')) {
                        $photoError = $this->setPhotoFromMediaId((int) $request->photo_id, $blog);
                        if ($photoError !== null) {
                            DB::rollBack();
                            return $photoError;
                        }
                    } else {
                        $blog->update(['photo_id' => null]);
                    }
                }

                if ($request->has('blog_tag_ids')) {
                    $blog->tags()->sync(
                        is_array($request->blog_tag_ids) ? array_filter(array_map('intval', $request->blog_tag_ids)) : []
                    );
                }

                if ($request->has('related_blog_ids')) {
                    $ids = is_array($request->related_blog_ids) ? $request->related_blog_ids : [];
                    $blog->relatedBlogs()->sync($this->publishedRelatedIds($ids, $blog->id));
                }

                $this->syncProducts($blog, $request);
                $newPath = BlogRedirect::path($blog);
                if ($before?->lte(now()) && $blog->published_at?->lte(now()) && $oldPath !== $newPath) {
                    BlogRedirect::write($oldPath, $newPath, 308, 'slug');
                }
                $this->auditPublication($request, $blog, $before);
                DB::commit();
                $blog->load(['photo', 'category', 'tags', 'relatedBlogs.photo', 'author.photo']);

                $this->logService->log([
                    'type' => 'entity_change',
                    'category' => 'blog',
                    'action' => 'blog.updated',
                    'description' => 'Blog post updated',
                    'subject_type' => 'blog',
                    'subject_id' => $blog->id,
                    'request_method' => 'PUT',
                    'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                    'ip' => request()?->ip(),
                    'user_agent' => request()?->userAgent(),
                    'status' => 'success',
                    'http_status' => 200,
                ]);

                return $this->successResponse($this->formatBlogForApi($blog) + ['product_ids' => $this->productIds($blog)], 'SUCCESS', 'Blog updated successfully.');
            } catch (\Exception $e) {
                DB::rollBack();
                throw $e;
            }
        } catch (ValidationException $e) {
            throw $e;
        } catch (UniqueConstraintViolationException $e) {
            return $this->errorResponse('SLUG_EXISTS', 'A blog with this slug already exists.', 422);
        } catch (\Exception $e) {
            Log::error('Blog update failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPDATE_FAILED', 'Failed to update blog.', 500);
        }
    }

    public function destroy(int $id, ?string $redirect = null, int $code = 308): JsonResponse
    {
        try {
            DB::beginTransaction();
            try {
                $blog = Blog::lockForUpdate()->find($id);
                if (!$blog) {
                    DB::rollBack();
                    return $this->errorResponse('NOT_FOUND', 'Blog not found.', 404);
                }
                if ($redirect !== null) {
                    BlogRedirect::write(BlogRedirect::path($blog), $redirect, $code, 'redirect_to');
                }
                $before = $blog->only(['slug', 'locale', 'published_at']);
                $blog->tags()->detach();
                $blog->relatedBlogs()->detach();
                // Do not forceDelete media: it may be from the media library and shared
                $blog->update(['photo_id' => null]);
                $blog->delete();
                LogService::audit(request()->user(), 'blog', 'blog.deleted',
                    ['before' => $before, 'after' => ['deleted_at' => $blog->deleted_at, 'redirect_to' => $redirect]], 'blog', $id);
                DB::commit();

                $this->logService->log([
                    'type' => 'entity_change',
                    'category' => 'blog',
                    'action' => 'blog.deleted',
                    'description' => 'Blog post deleted',
                    'subject_type' => 'blog',
                    'subject_id' => (int) $id,
                    'request_method' => 'DELETE',
                    'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                    'ip' => request()?->ip(),
                    'user_agent' => request()?->userAgent(),
                    'status' => 'success',
                    'http_status' => 200,
                ]);

                return $this->successResponse(null, 'BLOG_DELETED', 'Blog deleted successfully.');
            } catch (\Exception $e) {
                DB::rollBack();
                throw $e;
            }
        } catch (ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            Log::error('Blog destroy failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('DELETE_FAILED', 'Failed to delete blog.', 500);
        }
    }

    public function uploadPhoto(Request $request, int $id): JsonResponse
    {
        try {
            $blog = Blog::find($id);
            if (! $blog) {
                return $this->errorResponse('NOT_FOUND', 'Blog not found.', 404);
            }
            if (! $request->hasFile('photo') || ! $request->file('photo')->isValid()) {
                return $this->errorResponse('INVALID_FILE_UPLOAD', 'Invalid photo file.', 400);
            }
            $err = $this->uploadPhotoFile($request->file('photo'), $blog);
            if ($err !== null) {
                return $err;
            }
            $blog->load('photo');

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'blog',
                'action' => 'blog.photo_uploaded',
                'description' => 'Blog photo uploaded',
                'subject_type' => 'blog',
                'subject_id' => $blog->id,
                'request_method' => 'POST',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 201,
            ]);

            return $this->successResponse(
                ['photo' => $blog->getPhotoForApi()],
                'PHOTO_UPLOADED',
                'Blog photo uploaded successfully.',
                201
            );
        } catch (\Exception $e) {
            Log::error('Blog photo upload failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPLOAD_FAILED', 'Failed to upload blog photo.', 500);
        }
    }

    public function deletePhoto(int $id): JsonResponse
    {
        try {
            $blog = Blog::find($id);
            if (! $blog) {
                return $this->errorResponse('NOT_FOUND', 'Blog not found.', 404);
            }
            if (! $blog->photo_id) {
                return $this->successResponse(['photo' => null], 'NO_PHOTO', 'Blog has no photo.');
            }
            // Only forceDelete when removing via dedicated endpoint (we assume it was uploaded for this blog)
            $media = Media::find($blog->photo_id);
            if ($media) {
                $media->delete();
            }
            $blog->update(['photo_id' => null]);

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'blog',
                'action' => 'blog.photo_deleted',
                'description' => 'Blog photo removed',
                'subject_type' => 'blog',
                'subject_id' => $blog->id,
                'request_method' => 'DELETE',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse(['photo' => null], 'PHOTO_DELETED', 'Blog photo deleted successfully.');
        } catch (\Exception $e) {
            Log::error('Blog photo delete failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('DELETE_FAILED', 'Failed to delete blog photo.', 500);
        }
    }

    /**
     * Attach an existing media (from media library) as blog photo. Validates that media exists and is image type.
     */
    protected function setPhotoFromMediaId(int $mediaId, Blog $blog): ?JsonResponse
    {
        $media = Media::find($mediaId);
        if (! $media || $media->is_private) {
            return $this->errorResponse('MEDIA_NOT_FOUND', 'Media not found.', 404);
        }
        if ($media->type !== Media::TYPE_IMAGE) {
            return $this->errorResponse('INVALID_MEDIA_TYPE', 'Media must be an image.', 422);
        }
        $blog->update(['photo_id' => $mediaId]);

        return null;
    }

    protected function uploadPhotoFile($file, Blog $blog): ?JsonResponse
    {
        if (! $this->imageService->validateImage($file, 10 * 1024 * 1024)) {
            return $this->errorResponse('INVALID_IMAGE_OR_FILE_TOO_LARGE', 'Photo must be JPEG, PNG, GIF or WebP. Maximum size is 10MB.', 400);
        }

        $processedData = null;
        try {
            if ($blog->photo_id) {
                $old = Media::find($blog->photo_id);
                if ($old) {
                    $old->delete();
                }
            }

            $processedData = $this->imageService->processImage($file, 1920, 1080);
            $media = Media::create([
                'user_id' => auth()->id(),
                'filename' => $processedData['filename'],
                'original_filename' => $file->getClientOriginalName(),
                'mime_type' => $processedData['mime_type'],
                'size' => $processedData['size'],
                'disk' => 'public',
                'path' => $processedData['path'],
                'type' => Media::TYPE_IMAGE,
                'width' => $processedData['width'],
                'height' => $processedData['height'],
                'is_private' => false,
                'metadata' => $processedData['metadata'],
                'alt_text' => $blog->title,
                'description' => 'Blog photo: ' . $blog->title,
            ]);
            $blog->update(['photo_id' => $media->id]);

            return null;
        } catch (\Exception $e) {
            if ($processedData && ! empty($processedData['path'])) {
                Storage::disk('public')->delete($processedData['path']);
            }
            throw $e;
        }
    }

    protected function makeBlogSlug(string $value): string
    {
        $slug = Str::slug($value, '-', null);
        $slug = trim($slug, '-');
        if ($slug === '') {
            $slug = 'post';
        }
        if (mb_strlen($slug) > 200) {
            $slug = rtrim(mb_substr($slug, 0, 200), '-');
        }

        return $slug;
    }

    protected function slugExists(string $slug, ?int $excludeId = null): bool
    {
        $query = Blog::withTrashed()->where('slug', $slug);
        if ($excludeId !== null) {
            $query->where('id', '!=', $excludeId);
        }

        return $query->exists();
    }

    protected function uniqueBlogSlug(string $base, ?int $excludeId = null): string
    {
        $base = $base !== '' ? $base : 'post';
        $slug = $base;
        $n = 1;
        while ($this->slugExists($slug, $excludeId)) {
            $slug = $base . '-' . $n;
            $n++;
        }

        return $slug;
    }

    /**
     * Apply status filter to admin blog list query.
     * Allowed values: published, draft, scheduled.
     */
    protected function applyStatusFilter(\Illuminate\Database\Eloquent\Builder $query, string $status): void
    {
        $status = strtolower(trim($status));
        if ($status === 'published') {
            $query->whereNotNull('published_at')->where('published_at', '<=', now());
        } elseif ($status === 'draft') {
            $query->where(function ($q) {
                $q->whereNull('published_at')->orWhere('published_at', '>', now());
            });
        } elseif ($status === 'scheduled') {
            $query->whereNotNull('published_at')->where('published_at', '>', now());
        }
    }

    /**
     * @param  array<int|string>  $ids
     * @return list<int>
     */
    protected function publishedRelatedIds(array $ids, int $excludeId): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));
        $ids = array_values(array_diff($ids, [$excludeId]));
        if ($ids === []) {
            return [];
        }

        return Blog::published()->whereIn('id', $ids)->pluck('id')->all();
    }

    public function formatBlogForApi(Blog $blog, bool $forPublic = false): array
    {
        $arr = $blog->toArray();
        $arr['photo'] = $blog->getPhotoForApi();
        unset($arr['photo_id']);
        $arr['category'] = $blog->category ? $blog->category->only(['id', 'name', 'slug']) : null;
        $arr['author'] = $blog->author ? $blog->author->formatForApi(false) : null;
        unset($arr['author_id']);
        $arr['tags'] = $blog->tags ? $blog->tags->map(fn ($t) => $t->only(['id', 'name', 'slug']))->values()->all() : [];
        $related = $blog->relatedBlogs;
        if ($forPublic && $related) {
            $related = $related->filter(fn (Blog $b) => $b->locale === $blog->locale && $b->published_at && $b->published_at->lte(now()));
        }
        $arr['related_blogs'] = $related
            ? $related->map(fn (Blog $b) => [
                'id' => $b->id,
                'title' => $b->title,
                'slug' => $b->slug,
                'photo' => $b->getPhotoForApi(),
            ])->values()->all()
            : [];
        $arr['last_modified'] = $blog->updated_at?->toIso8601String();
        $content = BlogContent::render($blog->body);
        $arr['body'] = $content['html'];
        $arr['toc'] = $content['toc'];

        if ($forPublic) {
            $arr['approved_comments_count'] = (int) ($blog->approved_comments_count ?? $blog->comments()->where('status', \Modules\Website\Blog\Models\BlogComment::STATUS_APPROVED)->count());
        } else {
            $linkCounts = BlogLinkCounter::countFromHtml($blog->body ?? null);
            $arr['internal_links_count'] = $linkCounts['internal'];
            $arr['external_links_count'] = $linkCounts['external'];
        }

        return $arr;
    }

    public function formatBlogForPublic(Blog $blog): array
    {
        return $this->formatBlogForApi($blog, true);
    }

    private function formatPublicDetail(Blog $blog): array
    {
        if ($blog->relatedBlogs->isEmpty() && $blog->blog_category_id) {
            $blog->setRelation('relatedBlogs', Blog::publishedIn($blog->locale)
                ->where('blog_category_id', $blog->blog_category_id)
                ->where('blogs.id', '!=', $blog->id)
                ->with('photo')->orderByDesc('published_at')->orderByDesc('id')->limit(4)->get());
        }

        $locale = new ContentLocale($blog->locale);
        $products = ProductOffer::query($locale)->join('blog_products', 'blog_products.product_id', '=', 'products.id')
            ->where('blog_products.blog_id', $blog->id)->orderBy('blog_products.position')->get()
            ->map(fn ($product) => $locale->present(ProductOffer::present($product)));

        return $this->formatBlogForApi($blog, true) + [
            'products' => $products,
            'faqs' => FaqRepo::publicItems('blog', $blog->id),
        ];
    }

    private function syncProducts(Blog $blog, Request $request): void
    {
        if ($request->has('product_ids')) {
            $ordered = [];
            foreach (array_values($request->validated('product_ids')) as $position => $id) {
                $ordered[$id] = ['position' => $position];
            }
            $blog->products()->sync($ordered);
        }
    }

    private function productIds(Blog $blog): array
    {
        return $blog->products()->pluck('products.id')->all();
    }

    private function auditPublication(Request $request, Blog $blog, ?\Carbon\CarbonInterface $before): void
    {
        $after = $blog->published_at;
        if ($before?->toISOString() === $after?->toISOString()) {
            return;
        }
        $action = $after === null ? 'blog.unpublished' : ($after->isFuture() ? 'blog.scheduled' : 'blog.published');
        LogService::audit($request->user(), 'blog', $action,
            ['before' => ['published_at' => $before], 'after' => ['published_at' => $after]], 'blog', $blog->id);
    }
}
