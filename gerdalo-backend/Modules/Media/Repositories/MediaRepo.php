<?php

namespace Modules\Media\Repositories;

use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Modules\Media\Models\Media;
use Modules\Media\Services\ImageProcessingService;

class MediaRepo
{
    use ApiResponse;

    protected ImageProcessingService $imageService;

    public function __construct(ImageProcessingService $imageService)
    {
        $this->imageService = $imageService;
    }

    /**
     * Upload media file
     */
    public function upload(Request $request): JsonResponse
    {
        try {
            $file = $request->file('file');
            $isPrivate = $request->boolean('is_private', false);
            $altText = $request->input('alt_text');
            $description = $request->input('description');

            // Validate file
            if (! $file || ! $file->isValid()) {
                return $this->errorResponse('INVALID_FILE', 'Invalid file upload.', 400);
            }

            // Determine media type
            $mimeType = $file->getMimeType();
            $mediaType = Media::determineTypeFromMime($mimeType);

            // Process based on media type
            if ($mediaType === Media::TYPE_IMAGE) {
                return $this->uploadImage($file, $isPrivate, $altText, $description);
            }

            // For non-image files, store directly
            return $this->uploadFile($file, $isPrivate, $altText, $description);
        } catch (\Exception $e) {
            Log::error('Media upload failed', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return $this->errorResponse('UPLOAD_FAILED', 'Failed to upload media.', 500);
        }
    }

    /**
     * Upload and process image
     */
    protected function uploadImage(
        UploadedFile $file,
        bool $isPrivate = false,
        ?string $altText = null,
        ?string $description = null
    ): JsonResponse {
        // Validate image
        if (! $this->imageService->validateImage($file, Media::MAX_IMAGE_SIZE)) {
            return $this->errorResponse('INVALID_IMAGE', 'Invalid image or file too large. Maximum size is 10MB.', 400);
        }

        DB::beginTransaction();
        try {
            // Process image (compress, remove EXIF, convert to WebP)
            $processedData = $this->imageService->processImage($file);

            // Create media record
            $media = Media::create([
                'user_id' => Auth::id(),
                'filename' => $processedData['filename'],
                'original_filename' => $file->getClientOriginalName(),
                'mime_type' => $processedData['mime_type'],
                'size' => $processedData['size'],
                'disk' => 'public',
                'path' => $processedData['path'],
                'type' => Media::TYPE_IMAGE,
                'width' => $processedData['width'],
                'height' => $processedData['height'],
                'is_private' => $isPrivate,
                'metadata' => $processedData['metadata'],
                'alt_text' => $altText,
                'description' => $description,
            ]);

            DB::commit();

            Log::info('Image uploaded successfully', [
                'media_id' => $media->id,
                'user_id' => Auth::id(),
                'filename' => $media->filename,
            ]);

            return $this->successResponse($this->formatMediaResponse($media), 'IMAGE_UPLOADED', 'Image uploaded successfully.', 201);
        } catch (\Exception $e) {
            DB::rollBack();

            // Clean up uploaded file if exists
            if (isset($processedData['path'])) {
                Storage::disk('public')->delete($processedData['path']);
            }

            throw $e;
        }
    }

    /**
     * Upload non-image file with security validations
     */
    protected function uploadFile(
        UploadedFile $file,
        bool $isPrivate = false,
        ?string $altText = null,
        ?string $description = null
    ): JsonResponse {
        // Security validation
        $allowedMimeTypes = [
            // Documents
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'text/plain',
            'text/csv',
            // Videos
            'video/mp4',
            'video/mpeg',
            'video/quicktime',
            'video/x-msvideo',
            'video/webm',
            // Audio
            'audio/mpeg',
            'audio/wav',
            'audio/ogg',
            'audio/webm',
        ];

        $mimeType = $file->getMimeType();
        $mediaType = Media::determineTypeFromMime($mimeType);

        // Determine max size based on media type
        $maxSize = match ($mediaType) {
            Media::TYPE_VIDEO => Media::MAX_VIDEO_SIZE,
            Media::TYPE_DOCUMENT => Media::MAX_DOCUMENT_SIZE,
            default => Media::MAX_DOCUMENT_SIZE
        };

        // Validate file upload security
        if (!$this->imageService->validateFileUpload($file, $allowedMimeTypes, $maxSize)) {
            return $this->errorResponse('INVALID_FILE', 'Invalid file or file type not allowed. Maximum size exceeded.', 400);
        }

        DB::beginTransaction();
        try {
            // Generate unique and secure filename
            $extension = $file->getClientOriginalExtension();
            $sanitizedOriginalName = $this->imageService->sanitizeFilename($file->getClientOriginalName());
            $filename = uniqid() . '_' . time() . '.' . $extension;

            // Organize by media type, year, and month
            $typeFolder = match ($mediaType) {
                Media::TYPE_VIDEO => 'videos',
                Media::TYPE_DOCUMENT => 'documents',
                Media::TYPE_AUDIO => 'audio',
                default => 'files'
            };
            $path = $typeFolder . '/' . date('Y/m') . '/' . $filename;

            // Store file
            $file->storeAs(dirname($path), basename($path), 'public');

            // Create media record with sanitized data
            $media = Media::create([
                'user_id' => Auth::id(),
                'filename' => $filename,
                'original_filename' => $sanitizedOriginalName,
                'mime_type' => $mimeType,
                'size' => $file->getSize(),
                'disk' => 'public',
                'path' => $path,
                'type' => $mediaType,
                'is_private' => $isPrivate,
                'alt_text' => $altText,
                'description' => $description,
            ]);

            DB::commit();

            Log::info('File uploaded successfully', [
                'media_id' => $media->id,
                'user_id' => Auth::id(),
                'type' => $mediaType,
            ]);

            return $this->successResponse($this->formatMediaResponse($media), 'FILE_UPLOADED', 'File uploaded successfully.', 201);
        } catch (\Exception $e) {
            DB::rollBack();

            // Clean up uploaded file if exists
            if (isset($path)) {
                Storage::disk('public')->delete($path);
            }

            throw $e;
        }
    }

    /**
     * Get media list with filters
     */
    public function list(Request $request): JsonResponse
    {
        try {
            $query = Media::query();

            // Only show user's own media or public media
            $user = Auth::user();
            if ($user) {
                $query->where(function ($q) use ($user) {
                    $q->where('user_id', $user->id)
                        ->orWhere('is_private', false);
                });
            } else {
                // Guest users only see public media
                $query->where('is_private', false);
            }

            // Filter by type
            if ($request->has('type')) {
                $query->byType($request->input('type'));
            }

            // Filter by privacy
            if ($request->has('is_private')) {
                $isPrivate = $request->boolean('is_private');
                if ($isPrivate) {
                    $query->private();
                } else {
                    $query->public();
                }
            }

            // Search by filename or description
            if ($request->has('search')) {
                $search = $request->input('search');
                $query->where(function ($q) use ($search) {
                    $q->where('original_filename', 'like', "%{$search}%")
                        ->orWhere('description', 'like', "%{$search}%")
                        ->orWhere('alt_text', 'like', "%{$search}%");
                });
            }

            // Order by
            $orderBy = $request->input('order_by', 'created_at');
            $orderDirection = $request->input('order_direction', 'desc');
            $query->orderBy($orderBy, $orderDirection);

            // Paginate
            $perPage = min($request->input('per_page', 20), 100);
            $media = $query->paginate($perPage);

            return $this->successResponse(
                [
                    'data' => $media->items(),
                    'pagination' => [
                        'current_page' => $media->currentPage(),
                        'per_page' => $media->perPage(),
                        'total' => $media->total(),
                        'last_page' => $media->lastPage(),
                    ],
                ],
                'MEDIA_LIST_RETRIEVED',
                'Media list retrieved successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Failed to list media', [
                'error' => $e->getMessage(),
            ]);

            return $this->errorResponse('MEDIA_LIST_FAILED', 'Failed to retrieve media list.', 500);
        }
    }

    /**
     * Get single media by ID
     */
    public function show(int $id): JsonResponse
    {
        try {
            $media = Media::find($id);

            if (! $media) {
                return $this->errorResponse('MEDIA_NOT_FOUND', 'Media not found.', 404);
            }

            // Check access permissions
            if ($media->is_private && $media->user_id !== Auth::id()) {
                return $this->errorResponse('ACCESS_DENIED', 'Access denied.', 403);
            }

            return $this->successResponse($this->formatMediaResponse($media), 'MEDIA_RETRIEVED', 'Media retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('Failed to retrieve media', [
                'media_id' => $id,
                'error' => $e->getMessage(),
            ]);

            return $this->errorResponse('MEDIA_RETRIEVAL_FAILED', 'Failed to retrieve media.', 500);
        }
    }

    /**
     * Delete media (soft delete)
     */
    public function delete(int $id): JsonResponse
    {
        try {
            $media = Media::find($id);

            if (! $media) {
                return $this->errorResponse('MEDIA_NOT_FOUND', 'Media not found.', 404);
            }

            // Check ownership
            if ($media->user_id !== Auth::id()) {
                return $this->errorResponse('PERMISSION_DENIED', 'You do not have permission to delete this media.', 403);
            }

            // Soft delete
            $deleted = DB::transaction(function () use ($id) {
                $locked = Media::query()->lockForUpdate()->find($id);
                if ($locked === null) {
                    return true;
                }
                if (DB::table('catalog_model_media')->where('media_id', $id)->exists()
                    || DB::table('catalog_categories')->where('model_defaults->image_id', $id)->orWhere('model_defaults->guide_id', $id)->exists()
                    || DB::table('product_models')->where('raw_settings->model_3d_id', $id)->exists()
                    || DB::table('product_models')->whereNotNull('raw_settings')->pluck('raw_settings')
                        ->contains(fn ($settings) => in_array($id, array_column(json_decode($settings, true)['extra_photos'] ?? [], 'media_id')))
                    || DB::table('catalog_model_print_areas')->where('guide_media_id', $id)->exists()
                    || DB::table('product_images')->where('ready_source_media_id', $id)->exists()) {
                    return false;
                }

                return $locked->delete();
            });
            if (! $deleted) {
                return $this->errorResponse('MEDIA_IN_USE', 'This file is in use by a raw catalog item.', 409);
            }

            Log::info('Media soft deleted', [
                'media_id' => $media->id,
                'user_id' => Auth::id(),
            ]);

            return $this->successResponse(null, 'MEDIA_DELETED', 'Media deleted successfully.');
        } catch (\Exception $e) {
            Log::error('Failed to delete media', [
                'media_id' => $id,
                'error' => $e->getMessage(),
            ]);

            return $this->errorResponse('MEDIA_DELETION_FAILED', 'Failed to delete media.', 500);
        }
    }

    /**
     * Format media response
     */
    protected function formatMediaResponse(Media $media): array
    {
        return [
            'id' => $media->id,
            'filename' => $media->filename,
            'original_filename' => $media->original_filename,
            'mime_type' => $media->mime_type,
            'size' => $media->size,
            'size_kb' => $media->size_in_kb,
            'size_mb' => $media->size_in_mb,
            'type' => $media->type,
            'width' => $media->width,
            'height' => $media->height,
            'is_private' => $media->is_private,
            'url' => $media->url,
            'alt_text' => $media->alt_text,
            'description' => $media->description,
            'metadata' => $media->metadata,
            'created_at' => $media->created_at?->toIso8601String(),
            'updated_at' => $media->updated_at?->toIso8601String(),
        ];
    }
}
