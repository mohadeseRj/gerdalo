<?php

namespace Modules\Website\Pages\Repositories;

use App\Traits\ApiResponse;
use App\Traits\PaginationResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Modules\Media\Models\Media;
use Modules\Media\Services\ImageProcessingService;
use Modules\Website\Pages\Models\Page;

class PageRepo
{
    use ApiResponse, PaginationResponse;

    /** @var list<string> */
    public const MANAGED_SLUGS = [];

    public function __construct(
        protected ImageProcessingService $imageService
    ) {}

    /**
     * Format a page for API response (title, slug, description, body, updated_at, featured image).
     */
    public function formatPageForApi(Page $page): array
    {
        return [
            'id' => $page->id,
            'title' => $page->title,
            'slug' => $page->slug,
            'description' => $page->description,
            'body' => $page->body,
            'meta' => $page->meta,
            'created_at' => $page->created_at?->toIso8601String(),
            'updated_at' => $page->updated_at?->toIso8601String(),
            'featured_image' => $page->getPhotoForApi(),
        ];
    }

    /**
     * Public API: get one page by slug. Returns 404 if not found.
     */
    public function getBySlug(string $slug): JsonResponse
    {
        try {
            $slug = trim(rawurldecode($slug));
            $page = Page::with('photo')
                ->whereIn('slug', self::MANAGED_SLUGS)
                ->where('slug', $slug)
                ->first();

            if (! $page) {
                return $this->errorResponse('NOT_FOUND', 'Page not found.', 404);
            }

            return $this->successResponse(
                $this->formatPageForApi($page),
                'SUCCESS',
                'Page retrieved successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Page getBySlug failed: ' . $e->getMessage(), ['slug' => $slug]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve page.', 500);
        }
    }

    /**
     * Admin: list all pages (for admin UI). Supports search on title, slug, description.
     */
    public function index(Request $request): JsonResponse
    {
        try {
            $perPage = $this->getPerPage($request->get('per_page'));
            $search = $request->get('search');

            $query = Page::with('photo')
                ->whereIn('slug', self::MANAGED_SLUGS)
                ->orderBy('id');

            if ($search && is_string($search)) {
                $term = '%' . trim($search) . '%';
                $query->where(function ($q) use ($term) {
                    $q->where('title', 'like', $term)
                        ->orWhere('slug', 'like', $term)
                        ->orWhere('description', 'like', $term);
                });
            }

            $paginator = $query->paginate($perPage);
            $paginator->getCollection()->transform(fn (Page $page) => $this->formatPageForApi($page));

            return $this->paginatedResponse($paginator, 'SUCCESS', 'Pages retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('Page index failed: ' . $e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve pages.', 500);
        }
    }

    /**
     * Admin: get one page by ID (for editing).
     */
    public function show(int $id): JsonResponse
    {
        try {
            $page = Page::with('photo')
                ->whereIn('slug', self::MANAGED_SLUGS)
                ->find($id);

            if (! $page) {
                return $this->errorResponse('NOT_FOUND', 'Page not found.', 404);
            }

            return $this->successResponse(
                $this->formatPageForApi($page),
                'SUCCESS',
                'Page retrieved successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Page show failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve page.', 500);
        }
    }

    /**
     * Admin: update page content (title, description, body). Slug is not updatable.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        try {
            $page = Page::whereIn('slug', self::MANAGED_SLUGS)->find($id);

            if (! $page) {
                return $this->errorResponse('NOT_FOUND', 'Page not found.', 404);
            }

            $page->fill($request->only(['title', 'description', 'body', 'photo_id', 'meta']));
            $page->save(); // updated_at is auto-updated by Eloquent

            Log::info('Page updated', ['id' => $id, 'slug' => $page->slug]);

            return $this->successResponse(
                $this->formatPageForApi($page->fresh(['photo'])),
                'SUCCESS',
                'Page updated successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Page update failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPDATE_FAILED', 'Failed to update page.', 500);
        }
    }

    /**
     * Admin: upload featured image for a page (same as blog).
     */
    public function uploadPhoto(Request $request, int $id): JsonResponse
    {
        try {
            $page = Page::whereIn('slug', self::MANAGED_SLUGS)->find($id);
            if (! $page) {
                return $this->errorResponse('NOT_FOUND', 'Page not found.', 404);
            }
            if (! $request->hasFile('photo') || ! $request->file('photo')->isValid()) {
                return $this->errorResponse('INVALID_FILE_UPLOAD', 'Invalid photo file.', 400);
            }
            $err = $this->uploadPhotoFile($request->file('photo'), $page);
            if ($err !== null) {
                return $err;
            }
            $page->load('photo');

            return $this->successResponse(
                ['photo' => $page->getPhotoForApi()],
                'PHOTO_UPLOADED',
                'Page photo uploaded successfully.',
                201
            );
        } catch (\Exception $e) {
            Log::error('Page photo upload failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPLOAD_FAILED', 'Failed to upload page photo.', 500);
        }
    }

    /**
     * Admin: remove featured image from a page (same as blog).
     */
    public function deletePhoto(int $id): JsonResponse
    {
        try {
            $page = Page::whereIn('slug', self::MANAGED_SLUGS)->find($id);
            if (! $page) {
                return $this->errorResponse('NOT_FOUND', 'Page not found.', 404);
            }
            if (! $page->photo_id) {
                return $this->successResponse(['photo' => null], 'NO_PHOTO', 'Page has no photo.');
            }
            $media = Media::find($page->photo_id);
            if ($media) {
                $media->delete();
            }
            $page->update(['photo_id' => null]);

            return $this->successResponse(['photo' => null], 'PHOTO_DELETED', 'Page photo deleted successfully.');
        } catch (\Exception $e) {
            Log::error('Page photo delete failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('DELETE_FAILED', 'Failed to delete page photo.', 500);
        }
    }

    protected function uploadPhotoFile($file, Page $page): ?JsonResponse
    {
        if (! $this->imageService->validateImage($file, 10 * 1024 * 1024)) {
            return $this->errorResponse('INVALID_IMAGE_OR_FILE_TOO_LARGE', 'Photo must be JPEG, PNG, GIF or WebP. Maximum size is 10MB.', 400);
        }

        $processedData = null;
        try {
            if ($page->photo_id) {
                $old = Media::find($page->photo_id);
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
                'alt_text' => $page->title,
                'description' => 'Page photo: ' . $page->title,
            ]);
            $page->update(['photo_id' => $media->id]);

            return null;
        } catch (\Exception $e) {
            if ($processedData && ! empty($processedData['path'])) {
                Storage::disk('public')->delete($processedData['path']);
            }
            throw $e;
        }
    }
}
