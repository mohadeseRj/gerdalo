<?php

namespace Modules\Users\Repositories;

use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Modules\Users\Models\User;

class UserProfileRepo
{
    use ApiResponse;

    protected array $allowedFields = [
        'first_name',
        'last_name',
        'position',
        'phone',
        'about',
    ];

    public function updateMyProfile(Request $request): JsonResponse
    {
        try {
            /** @var User $user */
            $user = Auth::guard('api')->user();

            if (! $user) {
                return $this->errorResponse('UNAUTHENTICATED', 'Unauthenticated.', 401);
            }

            $fields = $request->only($this->allowedFields);
            if (!$user->isAdmin()) {
                unset($fields['phone']);
                \Illuminate\Support\Facades\DB::transaction(function () use ($user, $fields) {
                    $current = User::lockForUpdate()->findOrFail($user->id);
                    \Modules\Users\Support\MarketplaceIdentity::apply($current, $fields);
                });
                $user->refresh();
            } else {
                $user->update($fields);
            }
            $user->load(['avatar:id,path,disk']);

            Log::info('User profile updated', ['user_id' => $user->id]);

            return $this->successResponse(
                $this->formatProfileResponse($user),
                'PROFILE_UPDATED',
                'Profile updated successfully.'
            );
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            Log::error('Profile update failed', [
                'user_id' => Auth::id(),
                'error' => $e->getMessage(),
            ]);

            return $this->errorResponse('PROFILE_UPDATE_FAILED', 'Failed to update profile.', 500);
        }
    }

    protected function formatProfileResponse(User $user): array
    {
        return [
            'id' => $user->id,
            'email' => $user->email,
            'first_name' => $user->first_name,
            'last_name' => $user->last_name,
            'full_name' => trim($user->first_name . ' ' . $user->last_name),
            'phone' => $user->phone,
            'position' => $user->position,
            'about' => $user->about,
            'type' => $user->type,
            'role_ids' => is_array($user->role_ids) ? array_values($user->role_ids) : [],
            'avatar' => $user->getAvatarForApi(),
            'settings' => $this->formatSettingsResponse($user),
        ];
    }

    protected function formatSettingsResponse(User $user): array
    {
        return [
            'email_visible' => (bool) $user->email_visible,
            'phone_visible' => (bool) $user->phone_visible,
        ];
    }

    public function getPublicProfile(int $userId): JsonResponse
    {
        try {
            $user = User::with(['avatar'])
                ->where('id', $userId)
                ->where('is_active', true)
                ->first();

            if (! $user) {
                return $this->errorResponse('USER_NOT_FOUND', 'User not found.', 404);
            }

            return $this->successResponse(
                $this->formatPublicProfileResponse($user),
                'SUCCESS',
                'Profile retrieved successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Public profile retrieval failed', [
                'user_id' => $userId,
                'error' => $e->getMessage(),
            ]);

            return $this->errorResponse('PROFILE_RETRIEVAL_FAILED', 'Failed to retrieve profile.', 500);
        }
    }

    protected function formatPublicProfileResponse(User $user): array
    {
        $data = [
            'id' => $user->id,
            'full_name' => trim($user->first_name . ' ' . $user->last_name),
            'position' => $user->position,
            'about' => $user->about,
            'avatar' => $user->getAvatarForApi(),
        ];

        if ($user->email_visible ?? true) {
            $data['email'] = $user->email;
        }
        if (! $user->isDesigner() && ($user->phone_visible ?? true)) {
            $data['phone'] = $user->phone;
        }

        return $data;
    }

    public function getSettings(): JsonResponse
    {
        try {
            /** @var User $user */
            $user = Auth::guard('api')->user();

            if (! $user) {
                return $this->errorResponse('UNAUTHENTICATED', 'Unauthenticated.', 401);
            }

            return $this->successResponse(
                $this->formatSettingsResponse($user),
                'SUCCESS',
                'Settings retrieved successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Settings retrieval failed', [
                'user_id' => Auth::id(),
                'error' => $e->getMessage(),
            ]);

            return $this->errorResponse('SETTINGS_RETRIEVAL_FAILED', 'Failed to retrieve settings.', 500);
        }
    }

    public function updateSettings(Request $request): JsonResponse
    {
        try {
            /** @var User $user */
            $user = Auth::guard('api')->user();

            if (! $user) {
                return $this->errorResponse('UNAUTHENTICATED', 'Unauthenticated.', 401);
            }

            $allowed = ['email_visible', 'phone_visible'];
            $data = $request->only($allowed);

            foreach ($data as $key => $value) {
                if ($value !== null) {
                    $user->setAttribute($key, filter_var($value, FILTER_VALIDATE_BOOLEAN));
                }
            }

            $user->save();

            Log::info('User settings updated', ['user_id' => $user->id]);

            return $this->successResponse(
                $this->formatSettingsResponse($user),
                'SETTINGS_UPDATED',
                'Settings updated successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Settings update failed', [
                'user_id' => Auth::id(),
                'error' => $e->getMessage(),
            ]);

            return $this->errorResponse('SETTINGS_UPDATE_FAILED', 'Failed to update settings.', 500);
        }
    }
}
