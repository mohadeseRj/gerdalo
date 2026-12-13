<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Users\Http\Requests\Api\V1\AcceptDesignerTermsRequest;
use Modules\Users\Support\DesignerTerms;

final class DesignerAccountController extends Controller
{
    public function terms(Request $request, DesignerTerms $terms): JsonResponse
    {
        $current = $terms->current();

        return $this->panelData([
            'current' => $current,
            'accepted' => $current && $terms->accepted($request->user(), $current->version),
            'latest_acceptance' => $terms->latestAcceptance($request->user()),
        ]);
    }

    public function acceptTerms(AcceptDesignerTermsRequest $request, DesignerTerms $terms): JsonResponse
    {
        $data = $request->validated();
        $terms->accept($request->user(), (int) $data['version']);

        return $this->terms($request, $terms);
    }
}
