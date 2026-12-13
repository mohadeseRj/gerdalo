<?php

namespace Modules\Media\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Media\Http\Requests\UploadMediaRequest;
use Modules\Media\Repositories\MediaRepo;

class MediaController extends BaseApiController
{
    protected MediaRepo $mediaRepo;

    public function __construct(MediaRepo $mediaRepo)
    {
        $this->mediaRepo = $mediaRepo;
    }

    /**
     * Upload media file
     * 
     * @group Media Management
     */
    public function upload(UploadMediaRequest $request): JsonResponse
    {
        return $this->mediaRepo->upload($request);
    }

    /**
     * List media files
     * 
     * @group Media Management
     */
    public function index(Request $request): JsonResponse
    {
        return $this->mediaRepo->list($request);
    }

    /**
     * Get single media file
     * 
     * @group Media Management
     */
    public function show(int $id): JsonResponse
    {
        return $this->mediaRepo->show($id);
    }

    /**
     * Delete media file (soft delete)
     * 
     * @group Media Management
     */
    public function destroy(int $id): JsonResponse
    {
        return $this->mediaRepo->delete($id);
    }
}
