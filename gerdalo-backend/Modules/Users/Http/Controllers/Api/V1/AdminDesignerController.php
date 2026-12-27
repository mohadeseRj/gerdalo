<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Log\Services\LogService;
use Modules\Users\Http\Requests\Api\V1\AdminDesignerIndexRequest;
use Modules\Users\Http\Resources\Api\V1\DesignerProfileResource;
use Modules\Users\Models\User;
use Modules\Users\Notifications\MarketplaceNotice;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\DesignerTerms;

final class AdminDesignerController extends Controller
{
    public function index(AdminDesignerIndexRequest $request): JsonResponse
    {
        $data = $request->validated();
        $query = User::query()->designers()->with(['translations' => fn ($relation) => $relation->where('locale', 'fa')]);
        if (! empty($data['status'])) {
            $query->where('designer_status', $data['status']);
        }
        if (isset($data['q'])) {
            $pattern = $this->containsPattern($data['q']);
            $query->where(function ($search) use ($pattern) {
                foreach (['first_name', 'last_name', 'email', 'phone'] as $field) {
                    $search->orWhereRaw("$field LIKE ? ESCAPE '!'", [$pattern]);
                }
                $search->orWhereHas('translations', fn ($translation) => $translation->whereRaw("name LIKE ? ESCAPE '!'", [$pattern]));
            });
        }

        return $this->panelPage($query->latest('id')->paginate(20)->through($this->summary(...)));
    }

    public function show(Request $request, string $id, DesignerTerms $terms): JsonResponse
    {
        $designer = User::query()->designers()->findOrFail($id);
        $current = $terms->current();
        $profile = (new DesignerProfileResource($designer))->resolve($request);

        return $this->panelData(array_replace($this->summary($designer), [
            'name' => $profile['translations']['fa']['name'] ?: $this->accountName($designer),
            'profile' => $profile,
            'languages' => \Modules\Catalog\Services\AdminTranslationService::languages(),
            'reason' => $designer->designer_rejection_reason,
            'application' => $designer->designer_application,
            'current_terms_version' => $current?->version,
            'accepted_current_terms' => $current && $terms->accepted($designer, $current->version),
            'latest_acceptance' => $terms->latestAcceptance($designer),
            'last_login_at' => $designer->last_login_at,
        ]));
    }

    public function transition(Request $request, string $id, string $action, LogService $logs): JsonResponse
    {
        $data = $request->validate([
            'reason' => [$action === 'reject' ? 'required' : 'nullable', 'string', 'max:2000'],
            'application_id' => ['nullable', 'uuid'],
        ]);
        [$allowed, $target] = match ($action) {
            'approve' => [[DesignerAccess::PENDING], DesignerAccess::APPROVED],
            'reject' => [[DesignerAccess::PENDING], DesignerAccess::REJECTED],
            'disable' => [[DesignerAccess::APPROVED], DesignerAccess::DISABLED],
            'enable' => [[DesignerAccess::DISABLED], DesignerAccess::APPROVED],
        };
        $designer = DB::transaction(function () use ($id, $request, $action, $allowed, $target, $data, $logs) {
            $designer = User::query()->designers()->lockForUpdate()->findOrFail($id);
            abort_unless(in_array($designer->designer_status, $allowed, true), 409);
            if (in_array($action, ['approve', 'reject'], true)) {
                abort_unless(($designer->designer_application['id'] ?? null) === ($data['application_id'] ?? null), 409);
            }
            $before = $designer->only(['designer_status', 'designer_rejection_reason']);
            $designer->designer_status = $target;
            $designer->designer_rejection_reason = $action === 'reject' ? $data['reason'] : null;
            $designer->save();
            if ($target === DesignerAccess::APPROVED) {
                $designer->assignRole(User::TYPE_DESIGNER);
            } elseif ($target === DesignerAccess::DISABLED) {
                $designer->removeRole(User::TYPE_DESIGNER);
            }
            if ($action === 'approve') {
                \Modules\Users\Notifications\NoticePublisher::publish($designer, MarketplaceNotice::SELLER_APPROVED);
            } elseif ($action === 'reject') {
                \Modules\Users\Notifications\NoticePublisher::publish($designer, MarketplaceNotice::SELLER_REJECTED,
                    ['reason' => $designer->designer_rejection_reason]);
            }
            LogService::audit($request->user(), 'user', 'designer.'.$action, [
                'changes' => $logs->buildChangesMeta($before, $designer->only(array_keys($before))),
            ], 'user', $designer->id);

            return $designer;
        });

        return $this->panelData($this->summary($designer));
    }

    private function summary(User $designer): array
    {
        return [
            'id' => $designer->id,
            'name' => ($designer->relationLoaded('translations') ? $designer->translations->first()?->name : null)
                ?: $this->accountName($designer),
            'email' => $designer->email,
            'phone' => $designer->phone,
            'status' => $designer->designer_status,
            'is_active' => $designer->is_active,
            'email_verified' => $designer->hasVerifiedEmail(),
            'created_at' => $designer->created_at,
            'updated_at' => $designer->updated_at,
        ];
    }

    private function accountName(User $designer): string
    {
        return trim($designer->first_name.' '.$designer->last_name);
    }
}
