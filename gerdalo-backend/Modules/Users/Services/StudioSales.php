<?php

namespace Modules\Users\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Users\Services\Money\Ledger;

final class StudioSales
{
    private function sales(int $id)
    {
        return DB::table('designer_earnings as e')->join('orders as o', 'o.id', 'e.order_id')
            ->join('order_lines as l', 'l.id', 'e.order_line_id')
            ->leftJoin('catalog_variants as v', 'v.id', 'l.source_variant_id')
            ->where('e.designer_id', $id)->where('e.kind', 'sale')->whereNull('e.reversed_at')
            ->whereNotNull('o.paid_at')->whereNotIn('o.status', ['cancelled', 'refund_due', 'refunded']);
    }

    private function totals($rows): array
    {
        return ['units' => $rows->unique('line')->sum('quantity'), 'income' => $rows->sum('share_toman')];
    }

    public function report(int $id, array $data): array
    {
        $today = now('Asia/Tehran')->startOfDay();
        $days = $data['days'] ?? '30';
        $end = $days === 'custom' ? Carbon::parse($data['end'], 'Asia/Tehran') : $today;
        $first = $days === 'all' ? $this->sales($id)->min('o.paid_at') : null;
        $start = match ($days) {
            'custom' => Carbon::parse($data['start'], 'Asia/Tehran'),
            'all' => $first ? Carbon::parse($first)->setTimezone('Asia/Tehran')->startOfDay() : $today,
            default => $today->copy()->subDays((int) $days - 1),
        };
        $from = $start->copy()->subDays((int) $start->diffInDays($end) + 1);
        $rows = $this->sales($id)->where('o.paid_at', '>=', $from->copy()->setTimezone(config('app.timezone')))
            ->where('o.paid_at', '<', $end->copy()->addDay()->setTimezone(config('app.timezone')))
            ->orderBy('o.paid_at')->get(['o.paid_at', 'e.name', 'e.studio_work_id', 'e.share_toman',
                'e.quantity', 'l.id as line', 'l.product_id', 'v.product_model_id', 'e.product']);
        foreach ($rows as $row) {
            $row->day = Carbon::parse($row->paid_at)->setTimezone('Asia/Tehran')->toDateString();
            $label = json_decode($row->product ?? '[]', true);
            $row->model = $label['fa']['model'] ?? $label['fa']['name'] ?? (string) $row->product_model_id;
        }
        [$current, $previous] = $rows->partition(fn ($row) => $row->day >= $start->toDateString());
        $range = [$start->toDateString(), $end->toDateString()];
        $works = DB::table('studio_works')->where('designer_id', $id)->pluck('name', 'id');
        $favorites = DB::table('catalog_favorites')->where('type', 'design')->whereIn('item_id', $works->keys())
            ->selectRaw('item_id, count(*) as total')->groupBy('item_id')->pluck('total', 'item_id');
        $designs = $current->groupBy('studio_work_id')->map(fn ($group, $key) => $this->totals($group) + [
            'name' => $group->first()->name, 'favorites' => (int) ($favorites[$key] ?? 0),
        ]);
        foreach ($works as $key => $name) {
            $designs[$key] ??= ['name' => $name, 'units' => 0, 'income' => 0, 'favorites' => (int) ($favorites[$key] ?? 0)];
        }
        $collections = DB::table('catalog_collections')->where('designer_id', $id)->whereNull('deleted_at')->pluck('id');
        $names = DB::table('content_translations')->whereIn('collection_id', $collections)->where('locale', 'fa')
            ->pluck('name', 'collection_id');
        $visits = DB::table('catalog_collection_views')->whereIn('collection_id', $collections)->whereBetween('day', $range)
            ->selectRaw('collection_id, sum(views) as total')->groupBy('collection_id')->pluck('total', 'collection_id');
        $monthly = ($data['group'] ?? 'day') === 'month';

        return [
            'current' => $this->totals($current), 'previous' => $this->totals($previous),
            'views' => (int) DB::table('designer_profile_views')->where('designer_id', $id)->whereBetween('day', $range)->sum('views'),
            'collections' => $collections->map(fn ($key) => ['name' => $names[$key] ?? '', 'views' => (int) ($visits[$key] ?? 0)]),
            'designs' => $designs->sortByDesc('units')->values(),
            'models' => $current->groupBy('product_model_id')->map(fn ($group) => $this->totals($group) + ['name' => $group->first()->model])->values(),
            'ready' => $this->totals($current->whereNotNull('product_id')),
            'custom' => $this->totals($current->whereNull('product_id')),
            'chart' => $current->groupBy(fn ($row) => $monthly ? substr($row->day, 0, 7) : $row->day)
                ->map(fn ($group, $date) => $this->totals($group) + ['date' => $date])->values(),
            'dashboard' => $this->dashboard($id, $today),
        ];
    }

    private function dashboard(int $id, Carbon $today): array
    {
        $rows = $this->sales($id)->where('o.paid_at', '>=', $today->copy()->subDays(31)->setTimezone(config('app.timezone')))
            ->get(['o.paid_at', 'e.name', 'e.studio_work_id', 'e.share_toman', 'e.quantity', 'l.id as line']);
        $month = $today->copy()->startOfMonth();
        $recent = $today->copy()->subDays(29);
        $balances = Ledger::balances($id);
        $states = DB::table('studio_works')->where('designer_id', $id)->selectRaw('status, count(*) as total')
            ->groupBy('status')->pluck('total', 'status');
        $jobs = DB::table('design_assignments as a')->join('design_jobs as j', 'j.id', 'a.job_id')
            ->where('a.designer_id', $id)->where(fn ($query) => $query->where('a.status', 'new')
                ->orWhere(fn ($q) => $q->where('a.status', 'accepted')->where('j.state', 'changes')))
            ->pluck('j.id');
        return [
            'month' => $this->totals($rows->filter(fn ($row) => Carbon::parse($row->paid_at)->gte($month))),
            'debt' => $balances['debt'], 'available' => $balances['available'], 'states' => $states,
            'jobs' => $jobs,
            'payout' => DB::table('designer_payouts')->where('designer_id', $id)->latest('id')->value('status') === 'rejected',
            'top' => $rows->filter(fn ($row) => Carbon::parse($row->paid_at)->gte($recent))->groupBy('studio_work_id')
                ->map(fn ($group) => $this->totals($group) + ['name' => $group->first()->name])
                ->sortByDesc('units')->take(3)->values(),
        ];
    }
}
