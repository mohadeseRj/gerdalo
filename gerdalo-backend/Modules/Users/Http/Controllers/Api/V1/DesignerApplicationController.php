<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\MarketplaceIdentity;

final class DesignerApplicationController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return $this->panelData($this->profileStatus($request->user()));
    }

    private function profileStatus(User $user): array
    {
        return [
            'level' => DesignerAccess::allowsPanel($user) ? 2 : 1,
            'status' => $user->designer_status,
            'reason' => in_array($user->designer_status, [DesignerAccess::REJECTED, DesignerAccess::REPAIR]) ? $user->designer_rejection_reason : null,
            'application' => $user->designerApplicationSummary(),
            'required_identity' => MarketplaceIdentity::missing($user),
        ];
    }
}
