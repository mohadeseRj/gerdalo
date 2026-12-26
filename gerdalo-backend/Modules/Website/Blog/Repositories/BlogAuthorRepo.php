<?php

namespace Modules\Website\Blog\Repositories;

use App\Traits\ApiResponse;
use App\Traits\PaginationResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Log\Services\LogService;
use Modules\Media\Models\Media;
use Modules\Media\Services\ImageProcessingService;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Models\BlogAuthor;
use Modules\Website\Blog\Models\BlogComment;

class BlogAuthorRepo
{
    use ApiResponse, PaginationResponse;

    public function __construct(
        protected ImageProcessingService $imageService,
        protected LogService $logService
    ) {}

    public function index(Request $request): JsonResponse
    {
        try {
            $perPage = $this->getPerPage($request->get('per_page'));
            $search = $request->get('search');

            $query = BlogAuthor::with('photo')->withCount(['blogs' => function ($q) {
                $q->published();
            }]);

            if ($search && is_string($search)) {
                $term = '%' . trim($search) . '%';
                $query->where(function ($q) use ($term) {
                    $q->where('name', 'like', $term)
                        ->orWhere('slug', 'like', $term)
                        ->orWhere('job_title', 'like', $term);
                });
            }

            $paginator = $query->orderBy('name')->paginate($perPage);
            $paginator->getCollection()->transform(function (BlogAuthor $author) {
                $arr = $author->formatForApi(true);
                $arr['blogs_count'] = (int) ($author->blogs_count ?? 0);

                return $arr;
            });

            return $this->paginatedResponse($paginator, 'SUCCESS', 'Authors retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('BlogAuthor index failed: ' . $e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve authors.', 500);
        }
    }

    public function showPublicBySlug(string $slug): JsonResponse
    {
        try {
            $slug = trim(rawurldecode($slug));
            $author = BlogAuthor::with('photo')
                ->withCount(['blogs' => fn ($q) => $q->published()])
                ->where('slug', $slug)
                ->first();

            if (! $author) {
                return $this->errorResponse('NOT_FOUND', 'Author not found.', 404);
            }

            $arr = $author->formatForApi(true);
            $arr['blogs_count'] = (int) ($author->blogs_count ?? 0);

            return $this->successResponse($arr, 'SUCCESS', 'Author retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('BlogAuthor showPublicBySlug failed: ' . $e->getMessage(), ['slug' => $slug]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve author.', 500);
        }
    }

    public function blogsBySlug(Request $request, string $slug): JsonResponse
    {
        try {
            $slug = trim(rawurldecode($slug));
            $author = BlogAuthor::where('slug', $slug)->first();
            if (! $author) {
                return $this->errorResponse('NOT_FOUND', 'Author not found.', 404);
            }

            $perPage = $this->getPerPage($request->get('per_page'));
            $paginator = Blog::publishedIn($request->route('lang'))
                ->where('author_id', $author->id)
                ->with(['photo', 'category', 'tags', 'author.photo', 'relatedBlogs.photo'])
                ->withCount(['comments as approved_comments_count' => function ($q) {
                    $q->where('status', BlogComment::STATUS_APPROVED);
                }])
                ->orderByDesc('published_at')
                ->orderByDesc('id')
                ->paginate($perPage);

            $paginator->getCollection()->transform(function (Blog $blog) {
                return app(BlogRepo::class)->formatBlogForPublic($blog);
            });

            return $this->paginatedResponse($paginator, 'SUCCESS', 'Author blogs retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('BlogAuthor blogsBySlug failed: ' . $e->getMessage(), ['slug' => $slug]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve author blogs.', 500);
        }
    }

    public function store(Request $request): JsonResponse
    {
        try {
            $slug = $request->filled('slug')
                ? Str::slug($request->slug)
                : $this->uniqueSlug(Str::slug($request->name));

            DB::beginTransaction();
            try {
                $author = BlogAuthor::create([
                    'name' => $request->name,
                    'slug' => $slug,
                    'bio' => $request->bio,
                    'short_bio' => $request->short_bio,
                    'job_title' => $request->job_title,
                    'socials' => $request->socials,
                    'meta_title' => $request->meta_title,
                    'meta_description' => $request->meta_description,
                    'photo_id' => $request->filled('photo_id') ? (int) $request->photo_id : null,
                ]);

                if ($request->hasFile('photo')) {
                    $photoError = $this->uploadPhotoFile($request->file('photo'), $author);
                    if ($photoError !== null) {
                        DB::rollBack();

                        return $photoError;
                    }
                }

                DB::commit();
                $author->load('photo');

                $this->logService->log([
                    'type' => 'entity_change',
                    'category' => 'blog_author',
                    'action' => 'blog_author.created',
                    'description' => 'Blog author created',
                    'subject_type' => 'blog_author',
                    'subject_id' => $author->id,
                    'request_method' => 'POST',
                    'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                    'ip' => request()?->ip(),
                    'user_agent' => request()?->userAgent(),
                    'status' => 'success',
                    'http_status' => 201,
                ]);

                return $this->successResponse($author->formatForApi(true), 'AUTHOR_CREATED', 'Author created successfully.', 201);
            } catch (\Exception $e) {
                DB::rollBack();
                throw $e;
            }
        } catch (\Exception $e) {
            Log::error('BlogAuthor store failed: ' . $e->getMessage());

            return $this->errorResponse('CREATE_FAILED', 'Failed to create author.', 500);
        }
    }

    public function show(int $id): JsonResponse
    {
        try {
            $author = BlogAuthor::with('photo')->find($id);
            if (! $author) {
                return $this->errorResponse('NOT_FOUND', 'Author not found.', 404);
            }

            return $this->successResponse($author->formatForApi(true), 'SUCCESS', 'Author retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('BlogAuthor show failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve author.', 500);
        }
    }

    public function update(Request $request, int $id): JsonResponse
    {
        try {
            $author = BlogAuthor::with('photo')->find($id);
            if (! $author) {
                return $this->errorResponse('NOT_FOUND', 'Author not found.', 404);
            }

            $slug = $author->slug;
            if ($request->filled('slug')) {
                $slug = Str::slug($request->slug);
                if (BlogAuthor::where('slug', $slug)->where('id', '!=', $id)->exists()) {
                    return $this->errorResponse('SLUG_EXISTS', 'An author with this slug already exists.', 422);
                }
            } elseif ($request->filled('name')) {
                $slug = $this->uniqueSlug(Str::slug($request->name), $id);
            }

            DB::beginTransaction();
            try {
                if ($author->slug !== $slug) {
                    foreach (['', '/en'] as $prefix) {
                        $path = $prefix.'/author/';
                        \App\Services\LocalizedRedirect::move($path.$author->slug, $path.$slug);
                    }
                }
                $author->update([
                    'name' => $request->filled('name') ? $request->name : $author->name,
                    'slug' => $slug,
                    'bio' => $request->has('bio') ? $request->bio : $author->bio,
                    'short_bio' => $request->has('short_bio') ? $request->short_bio : $author->short_bio,
                    'job_title' => $request->has('job_title') ? $request->job_title : $author->job_title,
                    'socials' => $request->has('socials') ? $request->socials : $author->socials,
                    'meta_title' => $request->has('meta_title') ? $request->meta_title : $author->meta_title,
                    'meta_description' => $request->has('meta_description') ? $request->meta_description : $author->meta_description,
                    'photo_id' => $request->has('photo_id')
                        ? ($request->photo_id !== null ? (int) $request->photo_id : null)
                        : $author->photo_id,
                ]);

                if ($request->hasFile('photo')) {
                    $photoError = $this->uploadPhotoFile($request->file('photo'), $author);
                    if ($photoError !== null) {
                        DB::rollBack();

                        return $photoError;
                    }
                }

                DB::commit();
                $author->load('photo');

                return $this->successResponse($author->formatForApi(true), 'SUCCESS', 'Author updated successfully.');
            } catch (\Exception $e) {
                DB::rollBack();
                throw $e;
            }
        } catch (\Exception $e) {
            Log::error('BlogAuthor update failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPDATE_FAILED', 'Failed to update author.', 500);
        }
    }

    public function destroy(int $id): JsonResponse
    {
        try {
            $author = BlogAuthor::find($id);
            if (! $author) {
                return $this->errorResponse('NOT_FOUND', 'Author not found.', 404);
            }

            $author->delete();

            return $this->successResponse(null, 'AUTHOR_DELETED', 'Author deleted successfully.');
        } catch (\Exception $e) {
            Log::error('BlogAuthor destroy failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('DELETE_FAILED', 'Failed to delete author.', 500);
        }
    }

    protected function uniqueSlug(string $base, ?int $excludeId = null): string
    {
        $slug = $base ?: 'author';
        $q = BlogAuthor::where('slug', $slug);
        if ($excludeId !== null) {
            $q->where('id', '!=', $excludeId);
        }
        $n = 1;
        while ($q->exists()) {
            $slug = ($base ?: 'author') . '-' . $n;
            $q = BlogAuthor::where('slug', $slug);
            if ($excludeId !== null) {
                $q->where('id', '!=', $excludeId);
            }
            $n++;
        }

        return $slug;
    }

    protected function uploadPhotoFile($file, BlogAuthor $author): ?JsonResponse
    {
        if (! $this->imageService->validateImage($file, 10 * 1024 * 1024)) {
            return $this->errorResponse('INVALID_IMAGE_OR_FILE_TOO_LARGE', 'Photo must be JPEG, PNG, GIF or WebP. Maximum size is 10MB.', 400);
        }

        $processedData = null;
        try {
            if ($author->photo_id) {
                $old = Media::find($author->photo_id);
                if ($old) {
                    $old->delete();
                }
            }

            $processedData = $this->imageService->processImage($file, 800, 800);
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
                'alt_text' => $author->name,
                'description' => 'Author photo: ' . $author->name,
            ]);
            $author->update(['photo_id' => $media->id]);

            return null;
        } catch (\Exception $e) {
            if ($processedData && ! empty($processedData['path'])) {
                Storage::disk('public')->delete($processedData['path']);
            }
            throw $e;
        }
    }
}
