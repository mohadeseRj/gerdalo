<?php

namespace Modules\Website\Contact\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Website\Contact\Http\Requests\Api\V1\UpdateContactRequest;
use Modules\Website\Contact\Repositories\ContactRepo;

/**
 * Admin API: CRUD for contact submissions. Website editors only.
 */
class ContactController extends BaseApiController
{
    public function index(Request $request, ContactRepo $repo): JsonResponse
    {
        return $repo->index($request);
    }

    public function show(string $id, ContactRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->show($validation['id']);
    }

    public function update(UpdateContactRequest $request, string $id, ContactRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->update($request, $validation['id']);
    }

    public function destroy(string $id, ContactRepo $repo): JsonResponse
    {
        $validation = $this->getValidatedId($id, 'id');
        if ($validation['error']) {
            return $validation['error'];
        }

        return $repo->destroy($validation['id']);
    }
}
