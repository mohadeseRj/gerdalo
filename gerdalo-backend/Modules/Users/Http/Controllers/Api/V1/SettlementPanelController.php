<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Exceptions\CodedError;
use App\Support\InputText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\Orders\OrderWorkflow;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;
use Modules\Users\Services\Money\BankAccounts;
use Modules\Users\Services\Money\EarningRows;
use Modules\Users\Services\Money\Earnings;
use Modules\Users\Services\Money\Ledger;
use Modules\Users\Services\Money\Payouts;
use Modules\Users\Support\DesignerAccess;

/** "Designers' settlements" of the panel (F-408): requests, bank changes, holds, debts and stop requests. */
final class SettlementPanelController
{
    public function __construct(private readonly Payouts $payouts, private readonly BankAccounts $banks,
        private readonly Earnings $earnings, private readonly EarningRows $rows) {}

    public function payouts(Request $request): JsonResponse
    {
        $data = $request->validate(['status' => 'nullable|in:open,paid,rejected,cancelled', 'page' => 'sometimes|integer|min:1']);
        $status = $data['status'] ?? 'open';
        $page = DB::table('designer_payouts')
            ->whereIn('status', $status === 'open' ? ['pending', 'transferring'] : [$status])
            ->orderBy('id', $status === 'open' ? 'asc' : 'desc')->paginate(20);
        $full = $request->user()->can('panel.iban.view');
        if ($full && $page->total()) LogService::audit($request->user(), 'settlements', 'payout.bank.view', [], 'designer_payout', 0);
        $names = $this->names(collect($page->items())->pluck('designer_id')->all());

        return $this->send(['data' => collect($page->items())->map(function ($payout) use ($full, $names) {
            $bank = $this->banks->open($payout->bank);
            $items = $this->rows->query()->where('e.payout_id', $payout->id)->orderBy('e.id')->get()->map($this->rows->present(...));

            return [
                'id' => $payout->id, 'designer' => $names[$payout->designer_id] ?? '', 'holder' => $bank['holder'],
                'iban' => $full ? $bank['iban'] : 'IR…'.substr($bank['iban'], -4),
                'amount' => (int) $payout->amount_toman, 'status' => $payout->status, 'reason' => $payout->reason,
                'date' => $payout->transfer_date, 'tracking' => $payout->tracking_code, 'at' => $this->time($payout->created_at),
                'bank_change' => $this->banks->pending((int) $payout->designer_id) !== null,
                'items' => $items,
            ];
        }), 'current_page' => $page->currentPage(), 'last_page' => $page->lastPage()]);
    }

    public function payout(Request $request, int $id, string $action): JsonResponse
    {
        if ($action === 'start') $this->payouts->start($request->user(), $id);
        elseif ($action === 'paid') {
            InputText::normalizeNumbers($request, 'tracking');
            $data = $request->validate(['date' => 'required|date_format:Y-m-d|before_or_equal:today', 'tracking' => 'required|string|max:100']);
            $this->payouts->paid($request->user(), $id, $data['date'], trim($data['tracking']));
        } else {
            $this->payouts->reject($request->user(), $id, $request->validate(['reason' => 'required|string|max:500'])['reason']);
        }

        return $this->send(['done' => true]);
    }

    public function bankChanges(Request $request): JsonResponse
    {
        $full = $request->user()->can('panel.iban.view');
        $found = DB::table('designer_bank_changes')->where('status', 'pending')->orderBy('id')->limit(100)->get();
        if ($full && $found->isNotEmpty()) LogService::audit($request->user(), 'settlements', 'bank.view', [], 'designer_bank_change', 0);
        $names = $this->names($found->pluck('designer_id')->all());
        $show = function (?string $payload) use ($full) {
            if (!$payload) return null;
            $bank = $this->banks->open($payload);

            return $full ? $bank : ['iban' => 'IR…'.substr($bank['iban'], -4), 'card' => '…'.substr($bank['card'], -4), 'holder' => $bank['holder']];
        };

        return $this->send(['data' => $found->map(fn ($change) => [
            'id' => $change->id, 'designer' => $names[$change->designer_id] ?? '', 'at' => $this->time($change->created_at),
            'previous' => $show($change->previous), 'next' => $show($change->payload),
        ])]);
    }

    public function bankChange(Request $request, int $id, string $action): JsonResponse
    {
        // Approving an account without seeing it would be approving blind.
        abort_unless($request->user()->can('panel.iban.view'), 403);
        $reason = $request->validate(['reason' => [$action === 'reject' ? 'required' : 'nullable', 'string', 'max:500']])['reason'] ?? null;
        $this->banks->decide($request->user(), $id, $action === 'approve', $reason);

        return $this->send(['done' => true]);
    }

    public function holds(): JsonResponse
    {
        $this->earnings->sweep();
        $flagged = $this->rows->query()->leftJoin('orders as o', 'o.id', 'e.order_id')->addSelect('o.shipped_at', 'o.amounts')
            ->where('e.kind', 'sale')->whereNotNull('e.flags')->whereNull('e.flag_cleared_at')
            ->whereNull('e.released_at')->whereNull('e.reversed_at')->orderBy('e.id')->limit(100)->get();
        $works = DB::table('studio_works')->whereNotNull('income_held_at')->whereNull('deleted_at')->orderBy('income_held_at')->get();
        $names = $this->names($flagged->pluck('designer_id')->merge($works->pluck('designer_id'))->all());

        return $this->send([
            'flagged' => $flagged->map(fn ($row) => $this->rows->present($row) + [
                'designer' => $names[$row->designer_id] ?? '', 'reasons' => json_decode($row->flags, true),
                'days' => (int) $row->flag_days, 'kept' => $row->held_at !== null,
                'invoice' => (int) (json_decode($row->amounts ?? '{}', true)['goods'] ?? 0),
                'release_at' => $row->shipped_at ? Earnings::releaseAt($row, $row->shipped_at)->toIso8601String() : null,
            ]),
            'works' => $works->map(fn ($work) => [
                'id' => $work->id, 'name' => $work->name, 'designer' => $names[$work->designer_id] ?? '',
                'reason' => $work->income_hold_reason, 'revision' => (int) $work->revision, 'at' => $this->time($work->income_held_at),
                'pending' => (int) DB::table('designer_earnings')->where('studio_work_id', $work->id)
                    ->whereNull('released_at')->whereNull('reversed_at')->sum('share_toman'),
            ]),
        ]);
    }

    public function hold(Request $request, int $id, string $action): JsonResponse
    {
        $order = DB::table('designer_earnings')->where('id', $id)->value('order_id');
        abort_unless($order, 404);
        DB::transaction(function () use ($request, $id, $action) {
            $row = DB::table('designer_earnings')->where('id', $id)->lockForUpdate()->first();
            if (!$row->flags || $row->flag_cleared_at || $row->released_at || $row->reversed_at) throw new CodedError('payout_changed');
            DB::table('designer_earnings')->where('id', $id)->update($action === 'release'
                ? ['flag_cleared_at' => now(), 'held_at' => null] : ['held_at' => now()]);
            LogService::audit($request->user(), 'settlements', "hold.$action", [], 'designer_earning', $id);
        });
        $this->earnings->sync((int) $order);

        return $this->send(['done' => true]);
    }

    public function releaseWork(Request $request, int $id): JsonResponse
    {
        $updated = DB::table('studio_works')->where('id', $id)->whereNotNull('income_held_at')
            ->update(['income_held_at' => null, 'income_hold_reason' => null, 'revision' => DB::raw('revision + 1')]);
        if (!$updated) throw new CodedError('payout_changed');
        LogService::audit($request->user(), 'settlements', 'hold.release_work', [], 'studio_work', $id);
        $this->earnings->sweep();

        return $this->send(['done' => true]);
    }

    public function designers(Request $request): JsonResponse
    {
        $data = $request->validate(['q' => 'nullable|string|max:100', 'page' => 'sometimes|integer|min:1']);
        $query = User::query()->designers()->whereIn('designer_status', [DesignerAccess::APPROVED, DesignerAccess::DISABLED]);
        if (!empty($data['q'])) {
            $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $data['q']).'%';
            $query->where(fn ($q) => $q->whereRaw("first_name LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("last_name LIKE ? ESCAPE '!'", [$pattern]));
        }
        $page = $query->orderBy('id')->paginate(20);
        $ids = collect($page->items())->pluck('id')->all();
        $names = $this->names($ids);
        $debts = DB::table('seller_registration_debts')->whereIn('user_id', $ids)->get()->keyBy('user_id');
        $stops = DB::table('designer_stop_requests')->whereIn('open_designer_id', $ids)->get()->keyBy('designer_id');

        return $this->send(['data' => collect($page->items())->map(function ($user) use ($names, $debts, $stops) {
            $balances = Ledger::balances($user->id);
            $debt = $debts[$user->id] ?? null;

            return [
                'id' => $user->id, 'name' => $names[$user->id] ?? '', 'status' => $user->designer_status,
                'balances' => $balances,
                'debt' => $debt ? ['initial' => (int) $debt->amount_toman, 'remaining' => (int) $debt->remaining_toman,
                    'deducted' => (int) DB::table('designer_earnings')->where('designer_id', $user->id)->whereNull('reversed_at')->sum('debt_toman')] : null,
                'stop_request' => isset($stops[$user->id]) ? ['at' => $this->time($stops[$user->id]->created_at), 'note' => $stops[$user->id]->note,
                    'open_orders' => DB::table('designer_earnings as e')->join('orders as o', 'o.id', 'e.order_id')->where('e.designer_id', $user->id)
                        ->whereIn('o.status', array_diff(OrderWorkflow::STATUSES, ['shipped', 'delivered']))->distinct()->count('e.order_id')] : null,
            ];
        }), 'current_page' => $page->currentPage(), 'last_page' => $page->lastPage()]);
    }

    /** The remaining registration debt is forgiven, with its reason in the history (F-408). */
    public function waive(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['reason' => 'required|string|max:500', 'remaining' => 'required|integer|min:1']);
        Ledger::locked($id, function () use ($request, $id, $data) {
            $remaining = Ledger::balances($id, true)['debt'];
            if ($remaining !== (int) $data['remaining']) throw new CodedError('amount_changed');
            Ledger::post($id, 'waive', ['debt' => -$remaining], ['reason' => $data['reason'], 'actor_id' => $request->user()->id]);
            LogService::audit($request->user(), 'settlements', 'debt.waive', ['amount' => $remaining], 'user', $id);
        });

        return $this->send(['done' => true]);
    }

    /** A correction is a row of its own with a reason; the share of a sale is never edited (F-408). */
    public function adjust(Request $request, int $id): JsonResponse
    {
        InputText::normalizeNumbers($request, 'amount');
        $data = $request->validate(['reason' => 'required|string|max:500', 'key' => 'required|uuid',
            'amount' => 'required|integer|not_in:0|between:-1000000000,1000000000']);
        abort_unless(User::query()->designers()->whereKey($id)->exists(), 404);
        Ledger::locked($id, function () use ($request, $id, $data) {
            // The same form sent twice writes one row.
            if (DB::table('designer_ledger')->where('entry_key', "adjust:{$data['key']}")->lockForUpdate()->exists()) return;
            $amount = (int) $data['amount'];
            if ($amount < 0 && -$amount > Ledger::balances($id, true)['available']) {
                throw ValidationException::withMessages(['amount' => 'کاهش از موجودی قابل برداشت بیشتر نمی‌شود.']);
            }
            Ledger::post($id, 'adjust', ['available' => $amount],
                ['reason' => $data['reason'], 'actor_id' => $request->user()->id, 'entry_key' => "adjust:{$data['key']}"]);
            Ledger::recover($id);
            LogService::audit($request->user(), 'settlements', 'ledger.adjust', ['amount' => $amount], 'user', $id);
        });

        return $this->send(['done' => true]);
    }

    private function names(array $ids): array
    {
        $art = DB::table('content_translations')->whereIn('designer_id', $ids)->where('locale', 'fa')->pluck('name', 'designer_id');

        return User::query()->whereIn('id', $ids)->get()->mapWithKeys(fn ($user) => [
            $user->id => ($art[$user->id] ?? null) ?: trim($user->first_name.' '.$user->last_name),
        ])->all();
    }

    private function time(string $value): string
    {
        return Carbon::parse($value, config('app.timezone'))->toIso8601String();
    }

    private function send(array $data): JsonResponse
    {
        return response()->json($data)->header('Cache-Control', 'private, no-store');
    }
}
