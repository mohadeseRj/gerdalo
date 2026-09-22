<?php

namespace Modules\Website\Contact\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Modules\Website\Contact\Http\Requests\Api\V1\SubmitContactRequest;
use Modules\Website\Contact\Repositories\ContactRepo;

/**
 * Public API: submit contact form. Rate limited by IP and email; honeypot and validation applied.
 */
class PublicContactController extends BaseApiController
{
    public function submit(SubmitContactRequest $request, ContactRepo $repo): JsonResponse
    {
        return $repo->submit($request);
    }
}
