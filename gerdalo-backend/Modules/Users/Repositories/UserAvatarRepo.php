<?php

namespace Modules\Users\Repositories;

use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Modules\Media\Models\Media;
use Modules\Media\Services\ImageProcessingService;
use Modules\Users\Models\User;

class UserAvatarRepo
{
    use ApiResponse;

    protected ImageProcessingService $imageService;

    public function __construct(ImageProcessingService $imageService)
    {
        $this->imageService = $imageService;
    }

    /**
     * Upload user avatar
     */
    public function uploadAvatar(Request $request): JsonResponse
    {
        try {
            $file = $request->file('avatar');

            if (!$file || !$file->isValid()) {
                return $this->errorResponse('INVALID_FILE_UPLOAD', 'Invalid file upload.', 400);
            }

            // Validate image
            if (!$this->imageService->validateImage($file, 5 * 1024 * 1024)) { // 5MB max for avatars
                return $this->errorResponse('INVALID_IMAGE_OR_FILE_TOO_LARGE', 'Invalid image or file too large. Maximum size is 5MB.', 400);
            }

            /** @var User $user */
            $user = Auth::user();

            DB::beginTransaction();
            try {
                $user = User::lockForUpdate()->findOrFail($user->id);
                $review = $user->isDesigner();
                // Delete old avatar if exists
                if (!$review && $user->avatar_id) {
                    $oldAvatar = Media::find($user->avatar_id);
                    if ($oldAvatar) {
                        // Force delete to remove file from storage
                        $oldAvatar->delete();
                    }
                }

                // Process avatar (resize, compress, remove EXIF)
                $processedData = $this->imageService->processAvatar($file);

                // Create media record for avatar
                $avatar = Media::create([
                    'user_id' => $user->id,
                    'filename' => $processedData['filename'],
                    'original_filename' => $file->getClientOriginalName(),
                    'mime_type' => $processedData['mime_type'],
                    'size' => $processedData['size'],
                    'disk' => 'public',
                    'path' => $processedData['path'],
                    'type' => Media::TYPE_IMAGE,
                    'width' => $processedData['width'],
                    'height' => $processedData['height'],
                    'is_private' => false, // Avatars are public
                    'metadata' => $processedData['metadata'],
                    'alt_text' => "{$user->first_name} {$user->last_name}'s avatar",
                    'description' => 'User avatar image',
                ]);

                // Update user's avatar_id
                if ($review) {
                    \Modules\Users\Services\DesignerProfileEditor::submitAvatar($user, $avatar->id);
                } else {
                    $user->update(['avatar_id' => $avatar->id]);
                }

                DB::commit();

                Log::info('Avatar uploaded successfully', [
                    'user_id' => $user->id,
                    'avatar_id' => $avatar->id,
                ]);

                return $this->successResponse(
                    [
                        'avatar' => [
                            'id' => $avatar->id,
                            'url' => $avatar->url,
                            'width' => $avatar->width,
                            'height' => $avatar->height,
                            'size_kb' => $avatar->size_in_kb,
                        ],
                        'user' => [
                            'id' => $user->id,
                            'full_name' => "{$user->first_name} {$user->last_name}",
                            'avatar_url' => $avatar->url,
                        ],
                    ],
                    'AVATAR_UPLOADED',
                    'Avatar uploaded successfully.',
                    201
                );
            } catch (\Exception $e) {
                DB::rollBack();

                // Clean up uploaded file if exists
                if (isset($processedData['path'])) {
                    \Illuminate\Support\Facades\Storage::disk('public')->delete($processedData['path']);
                }

                throw $e;
            }
        } catch (\Exception $e) {
            Log::error('Avatar upload failed', [
                'user_id' => Auth::id(),
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return $this->errorResponse('FAILED_TO_UPLOAD_AVATAR', 'Failed to upload avatar.', 500);
        }
    }

    /**
     * Get user avatar
     */
    public function getAvatar(?int $userId = null): JsonResponse
    {
        try {
            $userId = $userId ?? Auth::id();
            $user = User::find($userId);

            if (!$user) {
                return $this->errorResponse('USER_NOT_FOUND', 'User not found.', 404);
            }

            if (!$user->avatar_id) {
                return $this->successResponse(
                    ['avatar' => null],
                    'NO_AVATAR',
                    'No avatar set for this user.'
                );
            }

            $avatar = Media::find($user->avatar_id);

            if (!$avatar) {
                return $this->successResponse(
                    ['avatar' => null],
                    'AVATAR_NOT_FOUND',
                    'Avatar not found.'
                );
            }

            return $this->successResponse(
                [
                    'avatar' => [
                        'id' => $avatar->id,
                        'url' => $avatar->url,
                        'width' => $avatar->width,
                        'height' => $avatar->height,
                        'size_kb' => $avatar->size_in_kb,
                    ],
                ],
                'AVATAR_RETRIEVED',
                'Avatar retrieved successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Failed to retrieve avatar', [
                'user_id' => $userId,
                'error' => $e->getMessage(),
            ]);

            return $this->errorResponse('AVATAR_RETRIEVAL_FAILED', 'Failed to retrieve avatar.', 500);
        }
    }

    /**
     * Delete user avatar
     */
    public function deleteAvatar(): JsonResponse
    {
        try {
            /** @var User $user */
            $user = Auth::user();

            $proposal = $user->isDesigner() ? \Modules\Users\Services\DesignerProfileEditor::proposal($user) : [];
            if (!$user->avatar_id && empty($proposal['avatar_id'])) {
                return $this->errorResponse('NO_AVATAR_TO_DELETE', 'No avatar to delete.', 400);
            }

            DB::beginTransaction();
            try {
                $user = User::lockForUpdate()->findOrFail($user->id);
                if ($user->isDesigner()) {
                    \Modules\Users\Services\DesignerProfileEditor::submitAvatar($user, null);
                    DB::commit();

                    return $this->successResponse(null, 'AVATAR_DELETED', 'Avatar removal submitted for review.');
                }
                $avatar = Media::find($user->avatar_id);

                // Update user to remove avatar reference
                $user->update(['avatar_id' => null]);

                // Force delete avatar (removes file from storage)
                if ($avatar) {
                    $avatar->delete();
                }

                DB::commit();

                Log::info('Avatar deleted successfully', [
                    'user_id' => $user->id,
                ]);

                return $this->successResponse(null, 'AVATAR_DELETED', 'Avatar deleted successfully.');
            } catch (\Exception $e) {
                DB::rollBack();
                throw $e;
            }
        } catch (\Exception $e) {
            Log::error('Failed to delete avatar', [
                'user_id' => Auth::id(),
                'error' => $e->getMessage(),
            ]);

            return $this->errorResponse('AVATAR_DELETION_FAILED', 'Failed to delete avatar.', 500);
        }
    }
}
