<?php

namespace Modules\Users\Services\Money;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** Earnings as the studio and the panel list them, with the state each one is in (F-350). */
final class EarningRows
{
    public function page(int $designer, int $page): array
    {
        $found = $this->query()->where('e.designer_id', $designer)->orderByDesc('e.id')->paginate(20, ['*'], 'page', $page);

        return ['data' => collect($found->items())->map($this->present(...))->all(), 'current_page' => $found->currentPage(),
            'last_page' => $found->lastPage(), 'total' => $found->total()];
    }

    public function query()
    {
        return DB::table('designer_earnings as e')->leftJoin('designer_payouts as p', 'p.id', 'e.payout_id')
            ->leftJoin('studio_works as w', 'w.id', 'e.studio_work_id')
            ->select('e.*', 'p.status as payout_status', 'w.income_held_at', 'w.income_hold_reason');
    }

    public function present(object $row): array
    {
        $status = match (true) {
            $row->reversed_at !== null => 'reversed',
            $row->released_at === null => 'pending',
            $row->payout_status === 'paid' => 'paid',
            $row->payout_status !== null => 'settling',
            default => 'available',
        };

        return [
            'id' => $row->id, 'kind' => $row->kind, 'order' => (int) $row->order_id, 'job' => $row->job_id,
            'at' => Carbon::parse($row->created_at, config('app.timezone'))->toIso8601String(),
            'name' => $row->name, 'product' => $row->product ? json_decode($row->product, true) : null,
            'quantity' => (int) $row->quantity, 'share' => (int) $row->share_toman,
            'shown' => $row->shown_toman === null ? null : (int) $row->shown_toman,
            'debt' => (int) $row->debt_toman, 'status' => $status,
            // Why a waiting share is not counting down.
            'hold' => $status !== 'pending' || $row->kind !== 'sale' ? null : ($row->income_held_at ? 'copyright'
                : ($row->held_at || ($row->flags && !$row->flag_cleared_at) ? 'review' : null)),
            'hold_reason' => $status === 'pending' && $row->income_held_at ? $row->income_hold_reason : null,
        ];
    }
}
