<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Log\Models\LogEntry;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\DesignerTerms;

final class AdminDesignerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(DesignerAccess::STATUSES)],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $query = User::query()->designers()->with(['translations' => fn ($relation) => $relation->where('locale', 'fa')]);
        if (! empty($data['status'])) {
            $query->where('designer_status', $data['status']);
        }
        if (isset($data['q'])) {
            $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $data['q']).'%';
            $query->where(function ($search) use ($pattern) {
                foreach (['first_name', 'last_name', 'email', 'phone'] as $field) {
                    $search->orWhereRaw("$field LIKE ? ESCAPE '!'", [$pattern]);
                }
                $search->orWhereHas('translations', fn ($translation) => $translation->whereRaw("name LIKE ? ESCAPE '!'", [$pattern]));
            });
        }

        return response()->json($query->latest('id')->paginate(20)->through($this->summary(...)));
    }

    public function show(string $id, DesignerTerms $terms): JsonResponse
    {
        $designer = User::query()->designers()->findOrFail($id);
        $current = $terms->current();
        $profile = DesignerProfileController::profile($designer);

        return response()->json(['data' => array_replace($this->summary($designer), [
            'name' => $profile['translations']['fa']['name'] ?: $this->accountName($designer),
            'profile' => $profile,
            'languages' => \Modules\Catalog\Services\AdminTranslationService::languages(),
            'reason' => $designer->designer_rejection_reason,
            'current_terms_version' => $current?->version,
            'accepted_current_terms' => $current && $terms->accepted($designer, $current->version),
            'latest_acceptance' => $terms->latestAcceptance($designer),
            'last_login_at' => $designer->last_login_at,
        ])]);
    }

    public function transition(Request $request, string $id, string $action, LogService $logs): JsonResponse
    {
        $data = $action === 'reject'
            ? $request->validate(['reason' => ['required', 'string', 'max:2000']])
            : [];
        [$allowed, $target] = match ($action) {
            'approve' => [[DesignerAccess::PENDING, DesignerAccess::REJECTED], DesignerAccess::APPROVED],
            'reject' => [[DesignerAccess::PENDING], DesignerAccess::REJECTED],
            'disable' => [[DesignerAccess::APPROVED], DesignerAccess::DISABLED],
            'enable' => [[DesignerAccess::DISABLED], DesignerAccess::APPROVED],
        };
        $designer = DB::transaction(function () use ($id, $request, $action, $allowed, $target, $data, $logs) {
            $designer = User::query()->designers()->lockForUpdate()->findOrFail($id);
            abort_unless(in_array($designer->designer_status, $allowed, true), 409);
            $before = $designer->only(['designer_status', 'is_active', 'designer_rejection_reason']);
            $designer->designer_status = $target;
            $designer->is_active = $target === DesignerAccess::APPROVED;
            $designer->designer_rejection_reason = $data['reason'] ?? null;
            $designer->save();
            LogEntry::create([
                'type' => 'audit', 'category' => 'user', 'action' => 'designer.'.$action,
                'actor_id' => $request->user()->id, 'actor_type' => 'user', 'user_type' => User::TYPE_ADMIN,
                'subject_type' => 'user', 'subject_id' => $designer->id, 'status' => 'success',
                'meta' => ['changes' => $logs->buildChangesMeta($before, $designer->only(array_keys($before)))],
            ]);

            return $designer;
        });

        return response()->json(['data' => $this->summary($designer)]);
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
