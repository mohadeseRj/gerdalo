<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Modules\Users\Http\Requests\UpdateMyProfileRequest;
use Modules\Users\Http\Requests\UpdateSettingsRequest;
use Modules\Users\Repositories\UserProfileRepo;

class UserProfileController extends BaseApiController
{
    /**
     * Get public profile for a user by ID (no authentication required).
     * Returns only: full_name, email, position, region, country, counterparty.
     * Used for viewing each other's profiles.
     */
    public function showPublic(string $user_id, UserProfileRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($user_id, 'user_id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->getPublicProfile($validation['id']);
    }

    /**
     * Update the authenticated user's basic profile (name, region, country, position, phone).
     */
    public function update(UpdateMyProfileRequest $request, UserProfileRepo $repo): JsonResponse
    {
        abort_if($request->user()->isAdmin(), 403, 'به این بخش دسترسی نداری');
        return $repo->updateMyProfile($request);
    }

    /**
     * Get the authenticated user's settings (visibility: email, phone, counterparty, region/country).
     */
    public function showSettings(UserProfileRepo $repo): JsonResponse
    {
        return $repo->getSettings();
    }

    /**
     * Update the authenticated user's visibility settings.
     */
    public function updateSettings(UpdateSettingsRequest $request, UserProfileRepo $repo): JsonResponse
    {
        return $repo->updateSettings($request);
    }
}
