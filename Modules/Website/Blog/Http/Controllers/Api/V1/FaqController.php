<?php

namespace Modules\Website\Blog\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Blog\Http\Requests\Api\V1\StoreFaqRequest;
use Modules\Website\Blog\Http\Requests\Api\V1\UpdateFaqRequest;
use Modules\Website\Blog\Repositories\FaqRepo;

/**
 * Admin FAQ API (website editors) – full CRUD for FAQs.
 */
class FaqController extends BaseApiController
{
    public function index(Request $request, FaqRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function store(StoreFaqRequest $request, FaqRepo $repo): JsonResponse
    {
        return $repo->store($request);
    }

    public function show(string $id, FaqRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->show($validation['id']);
    }

    public function update(UpdateFaqRequest $request, string $id, FaqRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->update($request, $validation['id']);
    }

    public function destroy(string $id, FaqRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->destroy($validation['id']);
    }
}

