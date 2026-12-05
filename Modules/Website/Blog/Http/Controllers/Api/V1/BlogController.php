<?php

namespace Modules\Website\Blog\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Media\Repositories\MediaRepo;
use Modules\Website\Blog\Http\Requests\Api\V1\StoreBlogRequest;
use Modules\Website\Blog\Http\Requests\Api\V1\UpdateBlogRequest;
use Modules\Website\Blog\Http\Requests\Api\V1\UploadBlogInlineImageRequest;
use Modules\Website\Blog\Http\Requests\Api\V1\UploadBlogPhotoRequest;
use Modules\Website\Blog\Repositories\BlogRepo;

class BlogController extends BaseApiController
{
    use ApiResponse;
    public function index(Request $request, BlogRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function store(StoreBlogRequest $request, BlogRepo $repo): JsonResponse
    {
        return $repo->store($request);
    }

    public function show(string $id, BlogRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->show($validation['id']);
    }

    public function update(UpdateBlogRequest $request, string $id, BlogRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->update($request, $validation['id']);
    }

    public function destroy(Request $request, string $id, BlogRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        $data = $request->validate([
            'redirect_to' => ['nullable', 'string', 'max:500'],
            'redirect_code' => ['sometimes', 'integer', 'in:307,308'],
        ]);

        return $repo->destroy($validation['id'], $data['redirect_to'] ?? null, $data['redirect_code'] ?? 308);
    }

    public function uploadPhoto(UploadBlogPhotoRequest $request, string $id, BlogRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->uploadPhoto($request, $validation['id']);
    }

    public function deletePhoto(string $id, BlogRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->deletePhoto($validation['id']);
    }

    /**
     * Upload an image for use inside blog content (e.g. in an <img> tag).
     * Returns URL, id, and alt_text so the frontend can embed directly.
     */
    public function uploadInlineImage(UploadBlogInlineImageRequest $request, MediaRepo $mediaRepo): JsonResponse
    {
        $uploadRequest = Request::create('', 'POST', [
            'description' => '',
            'is_private' => false,
        ]);
        $uploadRequest->files->set('file', $request->file('image'));
        $uploadRequest->setUserResolver($request->getUserResolver());

        $response = $mediaRepo->upload($uploadRequest);
        $payload = $response->getData(true);

        if ($response->getStatusCode() !== 201 || empty($payload['data'])) {
            return $response;
        }

        $media = $payload['data'];

        return $this->successResponse([
            'url' => $media['url'],
            'id' => $media['id'],
        ], 'IMAGE_UPLOADED', 'Image uploaded. Use the URL in an <img> tag.', 201);
    }
}
