<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\MarketplaceIdentity;

final class DesignerApplicationController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return $this->panelData($this->profileStatus($request->user()));
    }

    public function store(Request $request): JsonResponse
    {
        $answers = $request->validate([
            'experience' => ['required', 'string', 'max:2000'],
            'plans' => ['required', 'string', 'max:2000'],
            'portfolio' => ['nullable', 'url:http,https', 'max:500'],
        ]);

        $user = DB::transaction(function () use ($request, $answers) {
            $user = User::query()->marketplace()->lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($user->is_active, 403);
            abort_unless(in_array($user->designer_status, [null, DesignerAccess::REJECTED], true), 409);

            $missing = MarketplaceIdentity::missing($user);
            if ($missing !== []) {
                throw ValidationException::withMessages(array_fill_keys($missing, ['identity_required']));
            }

            $user->designer_application = [
                'id' => (string) Str::uuid(),
                'submitted_at' => now()->toIso8601String(),
                ...$answers,
            ];
            $user->designer_status = DesignerAccess::PENDING;
            $user->designer_rejection_reason = null;
            $user->save();
            \Modules\Users\Notifications\NoticePublisher::admins('admin_review');

            return $user;
        }, 3);

        return $this->panelData($this->profileStatus($user), 201);
    }

    private function profileStatus(User $user): array
    {
        return [
            'level' => DesignerAccess::allowsPanel($user) ? 2 : 1,
            'status' => $user->designer_status,
            'reason' => $user->designer_status === DesignerAccess::REJECTED ? $user->designer_rejection_reason : null,
            'application' => $user->designer_application,
            'required_identity' => MarketplaceIdentity::missing($user),
        ];
    }
}
