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
            $query->where('users.designer_status', $data['status']);
        }
        if (isset($data['q'])) {
            $pattern = $this->containsPattern($data['q']);
            $query->where(function ($search) use ($pattern) {
                foreach (['first_name', 'last_name', 'email', 'phone'] as $field) {
                    $search->orWhereRaw("users.$field LIKE ? ESCAPE '!'", [$pattern]);
                }
                $search->orWhereHas('translations', fn ($translation) => $translation->whereRaw("name LIKE ? ESCAPE '!'", [$pattern]));
            });
        }

        $query->leftJoin('seller_requests as sr', 'sr.user_id', 'users.id')
            ->leftJoinSub(DB::table('users')->select('id as reviewer_id', 'first_name as reviewer_first', 'last_name as reviewer_last'), 'reviewer', 'reviewer.reviewer_id', '=', 'sr.reviewer_id')
            ->select('users.*', 'reviewer.reviewer_first', 'reviewer.reviewer_last')
            ->orderByRaw("CASE WHEN users.designer_status = 'pending_review' THEN 0 ELSE 1 END")
            ->orderByRaw('COALESCE(sr.submitted_at, users.updated_at)')->orderBy('users.id');
        return $this->panelPage($query->paginate(20)->through($this->summary(...)));
    }

    public function show(Request $request, string $id, DesignerTerms $terms): JsonResponse
    {
        $designer = User::query()->designers()->findOrFail($id);
        if ($designer->designer_status === DesignerAccess::PENDING) {
            DB::table('seller_requests')->where('user_id', $id)->whereNotNull('submitted_at')
                ->where(fn ($q) => $q->whereNull('opened_at')->orWhere('opened_at', '<', now()->subMinutes(15)))
                ->update(['reviewer_id' => $request->user()->id, 'opened_at' => now()]);
        }
        $requestRow = DB::table('seller_requests')->where('user_id', $id)->first();
        $reviewer = $requestRow?->reviewer_id ? User::find($requestRow->reviewer_id) : null;
        $current = $terms->current();
        $profile = (new DesignerProfileResource($designer))->resolve($request);

        return $this->panelData(array_replace($this->summary($designer), [
            'name' => $profile['translations']['fa']['name'] ?: $this->accountName($designer),
            'profile' => $profile,
            'languages' => \Modules\Catalog\Services\AdminTranslationService::languages(),
            'reason' => $designer->designer_rejection_reason,
            'application' => $designer->designer_application,
            'reviewer' => $reviewer ? $this->accountName($reviewer) : null,
            'has_form' => (bool) $requestRow?->submitted_at,
            'current_terms_version' => $current?->version,
            'accepted_current_terms' => $current && $terms->accepted($designer, $current->version),
            'latest_acceptance' => $terms->latestAcceptance($designer),
            'last_login_at' => $designer->last_login_at,
        ]));
    }

    public function transition(Request $request, string $id, string $action, LogService $logs): JsonResponse
    {
        $data = $request->validate([
            'reason' => [in_array($action, ['reject', 'repair', 'block']) ? 'required' : 'nullable', 'string', 'max:2000'],
            'application_id' => ['nullable', 'uuid'],
        ]);
        [$allowed, $target] = match ($action) {
            'approve' => [[DesignerAccess::PENDING], DesignerAccess::APPROVED],
            'reject' => [[DesignerAccess::PENDING], DesignerAccess::REJECTED],
            'repair' => [[DesignerAccess::PENDING], DesignerAccess::REPAIR],
            'block' => [[DesignerAccess::PENDING, DesignerAccess::REPAIR, DesignerAccess::REJECTED], DesignerAccess::BLOCKED],
            'disable' => [[DesignerAccess::APPROVED], DesignerAccess::DISABLED],
            'enable' => [[DesignerAccess::DISABLED], DesignerAccess::APPROVED],
        };
        $designer = DB::transaction(function () use ($id, $request, $action, $allowed, $target, $data, $logs) {
            $designer = User::query()->designers()->lockForUpdate()->findOrFail($id);
            abort_unless(in_array($designer->designer_status, $allowed, true), 409);
            if (in_array($action, ['approve', 'reject', 'repair', 'block'], true)) {
                abort_unless(($designer->designer_application['id'] ?? null) === ($data['application_id'] ?? null), 409);
            }
            $row = DB::table('seller_requests')->where('user_id', $id)->lockForUpdate()->first();
            if ($action === 'approve' && $row?->submitted_at) {
                abort_unless($request->user()->can('panel.identity.view') && $request->user()->can('panel.iban.view'), 403);
            }
            $before = $designer->only(['designer_status', 'designer_rejection_reason']);
            $designer->designer_status = $target;
            $designer->designer_rejection_reason = in_array($action, ['reject', 'repair', 'block']) ? $data['reason'] : null;
            $designer->save();
            if ($action === 'disable') {
                DB::table('designer_stop_requests')->where('open_designer_id', $designer->id)
                    ->update(['open_designer_id' => null, 'handled_at' => now()]);
            }
            if ($target === DesignerAccess::APPROVED) {
                $designer->assignRole(User::TYPE_DESIGNER);
            } elseif ($target === DesignerAccess::DISABLED) {
                $designer->removeRole(User::TYPE_DESIGNER);
            }
            if ($action === 'approve') {
                \Modules\Users\Services\SellerApproval::apply($designer, $row);
                \Modules\Users\Notifications\NoticePublisher::publish($designer, MarketplaceNotice::SELLER_APPROVED);
            } elseif (in_array($action, ['reject', 'repair', 'block'])) {
                $event = match ($action) { 'repair' => 'seller_repair', 'block' => 'seller_blocked', default => MarketplaceNotice::SELLER_REJECTED };
                \Modules\Users\Notifications\NoticePublisher::publish($designer, $event,
                    ['reason' => $designer->designer_rejection_reason]);
            }
            if ($row && in_array($action, ['approve', 'reject', 'repair', 'block'])) {
                DB::table('seller_requests')->where('user_id', $id)->update([
                    'reviewer_id' => null, 'opened_at' => null, 'decision_by' => $request->user()->id,
                    'step' => 1, 'completed' => 5, 'revision' => $row->revision + 1,
                ]);
            }
            LogService::audit($request->user(), 'user', 'designer.'.$action, [
                'changes' => $logs->buildChangesMeta($before, $designer->only(array_keys($before)), ['designer_rejection_reason']),
            ], 'user', $designer->id);

            return $designer;
        });

        $next = User::designers()->where('designer_status', DesignerAccess::PENDING)
            ->leftJoin('seller_requests as sr', 'sr.user_id', 'users.id')
            ->orderByRaw('COALESCE(sr.submitted_at, users.updated_at)')->orderBy('users.id')->value('users.id');
        return $this->panelData($this->summary($designer) + ['next_id' => $next]);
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
            'reviewer' => trim($designer->reviewer_first.' '.$designer->reviewer_last) ?: null,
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
