<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Log\Services\LogService;
use Modules\Catalog\Services\Orders\DesignJobs;
use Modules\Users\Services\Money\Ledger;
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
            'application' => $designer->designerApplicationSummary(),
            'reviewer' => $reviewer ? $this->accountName($reviewer) : null,
            'has_form' => (bool) $requestRow?->submitted_at,
            'current_terms_version' => $current?->version,
            'accepted_current_terms' => $current && $terms->accepted($designer, $current->version),
            'latest_acceptance' => $terms->latestAcceptance($designer),
            'last_login_at' => $designer->last_login_at,
            'portfolio' => $this->portfolio($designer, $request->user()),
        ]));
    }

    public function transition(Request $request, string $id, string $action, LogService $logs): JsonResponse
    {
        $data = $request->validate([
            'reason' => [in_array($action, ['reject', 'repair', 'block']) ? 'required' : 'nullable', 'string', 'max:2000'],
            'application_id' => ['nullable', 'uuid'],
            'replacement' => ['nullable', 'integer', 'min:1'],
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
                abort_unless($request->user()->can('panel.identity.view') && (empty(\Modules\Users\Services\SellerRequests::data($row)['iban']) || $request->user()->can('panel.iban.view')), 403);
            }
            if ($action === 'disable') {
                $voluntary = DB::table('designer_stop_requests')->where('open_designer_id', $id)->lockForUpdate()->first();
                if ($voluntary) {
                    Ledger::lock($designer->id);
                    $balance = Ledger::balances($designer->id, true);
                    abort_if($this->openOrders($designer)->exists() || DesignJobs::openFor($designer->id)->exists()
                        || $balance['pending'] || $balance['available'] || $balance['settling'], 409,
                        'ابتدا سفارش‌ها و کارهای باز را تعیین تکلیف و درآمد را تسویه کنید.');
                }
                app(DesignJobs::class)->transferOpen($designer, $request->user(), $data['replacement'] ?? null);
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

    public function factor(Request $request, int $id): JsonResponse
    {
        $limit = (int) $request->validate(['limit' => 'required|integer|between:301,1000'])['limit'];
        DB::transaction(function () use ($request, $id, $limit) {
            $designer = User::designers()->lockForUpdate()->findOrFail($id);
            abort_unless($designer->designer_status === DesignerAccess::APPROVED, 409);
            abort_if(\Modules\Users\Support\MarketplaceIdentity::missing($designer), 422);
            $previous = $designer->design_factor_limit;
            $designer->forceFill(['design_factor_limit' => $limit])->save();
            LogService::audit($request->user(), 'user', 'designer.factor', [
                'before' => $previous, 'after' => $limit,
            ], 'user', $id);
            \Modules\Catalog\Models\StudioWork::owned($designer)->whereNull('factor_basis')
                ->lockForUpdate()->each(function ($work) use ($limit) {
                    abort_if(($work->draft['factor'] ?? 0) > $limit, 422);
                    $work->factor_limit = $limit;
                    $work->revision++;
                    $work->save();
                });
        });
        return response()->json(['limit' => $limit]);
    }

    private function openOrders(User $designer)
    {
        return DB::table('orders')->whereNotIn('orders.status', ['delivered', 'cancelled', 'refunded'])
            ->where(function ($query) use ($designer) {
                $query->whereIn('orders.id', DB::table('designer_earnings')->where('designer_id', $designer->id)->select('order_id'))
                    ->orWhereIn('orders.id', DB::table('order_lines as l')->join('products as p', 'p.id', 'l.product_id')
                        ->where('p.designer_id', $designer->id)->select('l.order_id'));
            });
    }

    private function portfolio(User $designer, User $actor): array
    {
        $id = $designer->id;
        $income = $actor->can('panel.settlements.view');
        $jobs = DesignJobs::openFor($id)->get(['j.id', 'j.order_id']);
        return [
            'products' => DB::table('products')->where('designer_id', $id)->whereNull('deleted_at')->where('status', 'published')->count(),
            'orders' => $this->openOrders($designer)->count(),
            'jobs' => $jobs,
            'limit' => $designer->design_factor_limit,
            'can_limit' => $actor->can('panel.prices.update') && $designer->designer_status === DesignerAccess::APPROVED,
            'replacements' => $jobs->isNotEmpty() && $actor->can('panel.custom_orders.update')
                ? User::designers()->where('designer_status', 'approved')->where('is_active', true)
                    ->where('accepts_custom_work', true)->whereKeyNot($id)->get(['id', 'first_name', 'last_name']) : [],
            'stop' => DB::table('designer_stop_requests')->where('open_designer_id', $id)->first(['note', 'created_at']),
            'works' => DB::table('studio_works')->where('designer_id', $id)->whereNull('deleted_at')
                ->get(['id', 'name', 'status', 'factor_limit']),
            'sales' => DB::table('designer_earnings')->where('designer_id', $id)->where('kind', 'sale')->whereNull('reversed_at')->count(),
            'balances' => $income ? Ledger::balances($id) : null,
            'payouts' => $income ? DB::table('designer_payouts')->where('designer_id', $id)->latest('id')
                ->limit(50)->get(['id', 'amount_toman', 'status']) : [],
        ];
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
