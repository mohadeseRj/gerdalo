<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Users\Http\Requests\UploadAvatarRequest;
use Modules\Users\Repositories\UserAvatarRepo;

class UserAvatarController extends BaseApiController
{
    protected UserAvatarRepo $avatarRepo;

    public function __construct(UserAvatarRepo $avatarRepo)
    {
        $this->avatarRepo = $avatarRepo;
    }

    /**
     * Upload user avatar
     * 
     * @group User Profile
     */
    public function upload(UploadAvatarRequest $request): JsonResponse
    {
        return $this->avatarRepo->uploadAvatar($request);
    }

    /**
     * Get user avatar
     * 
     * @group User Profile
     */
    public function show(?int $userId = null): JsonResponse
    {
        return $this->avatarRepo->getAvatar($userId);
    }

    /**
     * Delete user avatar
     * 
     * @group User Profile
     */
    public function destroy(): JsonResponse
    {
        return $this->avatarRepo->deleteAvatar();
    }
}
