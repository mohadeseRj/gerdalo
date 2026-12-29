<?php

namespace Modules\Users\Services\Money;

use App\Services\MarketplaceSettings;
use Brick\Math\BigRational;
use Brick\Math\RoundingMode;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\PriceEngine;
use Modules\Users\Models\Order;
use Modules\Users\Notifications\NoticePublisher;

/**
 * Keeps the earnings of an order equal to what really happened to it (F-349 to F-351, F-357, F-391):
 * a sale is pending from payment, free some days after sending and returned with the order; a custom
 * design fee is pending from referral and free while its version is finally approved.
 */
final class Earnings
{
    /** Order statuses whose money went, or is going, back to the buyer. */
    private const RETURNED = ['cancelled', 'refund_due', 'refunded'];

    public function __construct(private readonly PriceEngine $engine) {}

    /** Safe to call at any time and as often as wanted. */
    public function sync(int $orderId): void
    {
        DB::transaction(function () use ($orderId) {
            $order = Order::whereNotNull('quote')->lockForUpdate()->find($orderId);
            if (!$order) return;
            $this->sales($order);
            $this->fees($order);
            $rows = DB::table('designer_earnings')->where('order_id', $order->id)->whereNull('reversed_at')
                ->orderBy('designer_id')->orderBy('id')->lockForUpdate()->get();
            foreach ($rows->groupBy('designer_id') as $designer => $own) {
                Ledger::lock((int) $designer);
                foreach ($own as $row) $row->kind === 'sale' ? $this->sale($order, $row) : $this->fee($row);
            }
        }, 5);
    }

    /** The scheduled run: orders not booked yet and sales whose waiting time is over. */
    public function sweep(?int $designer = null): void
    {
        if ($designer === null) {
            Order::whereNotNull('quote')->whereNotNull('paid_at')->whereNull('earnings_synced_at')->orderBy('id')->limit(200)
                ->pluck('id')->each(fn ($id) => rescue(fn () => $this->sync($id)));
        }
        $now = now();
        DB::table('designer_earnings as e')->join('orders as o', 'o.id', 'e.order_id')
            ->where('e.kind', 'sale')->whereNull('e.released_at')->whereNull('e.reversed_at')->whereNull('e.held_at')
            ->whereNotNull('o.shipped_at')->when($designer, fn ($q) => $q->where('e.designer_id', $designer))
            ->orderBy('o.shipped_at')->orderBy('e.id')->get(['e.order_id', 'e.release_days', 'e.flags', 'e.flag_days', 'e.flag_cleared_at', 'o.shipped_at'])
            ->filter(fn ($row) => $this->releaseAt($row, $row->shipped_at)->lte($now))
            ->pluck('order_id')->unique()->each(fn ($id) => rescue(fn () => $this->sync($id)));
    }

    public static function releaseAt(object $row, string $shipped): Carbon
    {
        $days = (int) $row->release_days + ($row->flags && !$row->flag_cleared_at ? (int) $row->flag_days : 0);

        return Carbon::parse($shipped, config('app.timezone'))->addDays($days);
    }

    private function sales(Order $order): void
    {
        if ($order->earnings_synced_at || !$order->paid_at) return;
        $lines = DB::table('order_lines')->where('order_id', $order->id)->orderBy('id')->get()->values();
        $rows = $lines->map(fn ($line) => ['quantity' => (int) $line->quantity] + (json_decode($line->pricing, true)['row'] ?? []))->all();
        $priced = $rows && !array_filter($rows, fn ($row) => !isset($row['table']));
        if ($priced && array_filter($rows, fn ($row) => !empty($row['designs']))) $this->book($order, $lines->all(), $rows);
        DB::table('orders')->where('id', $order->id)->update(['earnings_synced_at' => now()]);
        $order->earnings_synced_at = now();
    }

    private function book(Order $order, array $lines, array $rows): void
    {
        $values = MarketplaceSettings::read()['values'];
        $nets = $this->engine->designNets($rows);
        $quote = $this->engine->quote($rows);
        $found = $sums = [];
        foreach ($rows as $i => $row) {
            $all = array_reduce($nets[$i], fn ($sum, $net) => $sum->plus($net), BigRational::of(0));
            foreach ($row['designs'] ?? [] as $design => $options) {
                $weights = ($options['partners'] ?? []) ?: $this->owner((int) $design);
                foreach ($weights as $designer => $weight) {
                    $net = $nets[$i][$design]->multipliedBy($row['quantity'])->multipliedBy($weight)->dividedBy(10000);
                    // Whole tomans from a running total, rounded down: the parts never add up to more than the truth.
                    $key = "$design:$designer";
                    $before = $sums[$key] ?? BigRational::of(0);
                    $sums[$key] = $before->plus($net);
                    $share = $this->floor($sums[$key]) - $this->floor($before);
                    $shown = $all->isZero() ? 0 : $this->floor(BigRational::of($quote['lines'][$i]['display']['design'])
                        ->multipliedBy($row['quantity'])->multipliedBy($net)->dividedBy($all->multipliedBy($row['quantity'])));
                    $found[] = [
                        'designer' => (int) $designer, 'design' => (int) $design, 'line' => $lines[$i], 'share' => $share,
                        'shown' => $shown, 'quantity' => (int) $row['quantity'], 'factor' => (int) $options['factor'],
                    ];
                }
            }
        }
        $flags = $this->flags($order, $found, $values);
        $told = false;
        foreach ($found as $item) {
            if ($item['share'] < 1) continue;
            $work = $this->work($item['design']);
            $reasons = $flags[$item['designer']] ?? [];
            $key = "sale:{$item['line']->id}:{$item['design']}:{$item['designer']}";
            if (DB::table('designer_earnings')->where('source_key', $key)->exists()) continue;
            Ledger::lock($item['designer']);
            $id = DB::table('designer_earnings')->insertGetId([
                'source_key' => $key, 'designer_id' => $item['designer'], 'kind' => 'sale', 'order_id' => $order->id,
                'order_line_id' => $item['line']->id, 'studio_work_id' => $work?->id,
                'name' => $work?->name ?: DB::table('products')->where('design_version_id', $item['design'])->value('name'),
                'product' => $item['line']->label, 'quantity' => $item['quantity'], 'share_toman' => $item['share'],
                'shown_toman' => $item['shown'], 'release_days' => (int) $values['release_days'],
                'flags' => $reasons ? json_encode($reasons) : null, 'flag_days' => $reasons ? (int) $values['stop_days'] : 0,
                'created_at' => now(),
            ]);
            Ledger::post($item['designer'], 'sale', ['pending' => $item['share']], ['earning_id' => $id, 'entry_key' => "sale:$id"]);
            $designer = \Modules\Users\Models\User::find($item['designer']);
            if ($designer) {
                NoticePublisher::publish($designer, 'daily_sales', ['amount' => $item['share'], 'count' => $item['quantity']]);
            }
            if ($reasons && !$told) {
                $told = true;
                DB::afterCommit(fn () => rescue(fn () => NoticePublisher::admins('admin_hold', ['order' => $order->id])));
            }
        }
    }

    /** The oversight hold is off until the team filled all of its conditions (D-09). */
    private function flags(Order $order, array $found, array $values): array
    {
        foreach (['stop_share_percent', 'stop_bulk_count', 'stop_multiplier', 'stop_days'] as $key) {
            if (($values[$key] ?? null) === null || $values[$key] === '') return [];
        }
        $invoice = (int) ($order->amounts['goods'] ?? 0);
        $result = [];
        foreach (collect($found)->groupBy('designer') as $designer => $items) {
            $reasons = [];
            if ($invoice && BigRational::of($items->sum('share'))->multipliedBy(100)->dividedBy($invoice)
                ->isGreaterThan((string) $values['stop_share_percent'])) $reasons[] = 'share';
            $bulk = $items->filter(fn ($item) => BigRational::of($item['factor'])->dividedBy(100)->isGreaterThan((string) $values['stop_multiplier']))
                ->sum('quantity');
            if ($bulk >= (int) $values['stop_bulk_count']) $reasons[] = 'bulk';
            if ($reasons) $result[$designer] = $reasons;
        }

        return $result;
    }

    /** A design without a studio work belongs wholly to the designer of its product. */
    private function owner(int $design): array
    {
        $designer = DB::table('products')->join('users', 'users.id', 'products.designer_id')
            ->where('products.design_version_id', $design)->whereNotNull('users.designer_status')->value('users.id');

        return $designer ? [$designer => 10000] : [];
    }

    private function work(int $design): ?object
    {
        return DB::table('studio_works')->join('studio_work_products as swp', 'swp.studio_work_id', 'studio_works.id')
            ->join('products', 'products.id', 'swp.product_id')->where('products.design_version_id', $design)
            ->first(['studio_works.id', 'studio_works.name']);
    }

    private function fees(Order $order): void
    {
        $assignments = DB::table('design_assignments as a')->join('design_jobs as j', 'j.id', 'a.job_id')
            ->where('j.order_id', $order->id)->whereNotNull('a.fee_toman')->where('a.fee_toman', '>', 0)
            ->orderBy('a.id')->get(['a.id', 'a.designer_id', 'a.fee_toman', 'a.job_id', 'a.status']);
        foreach ($assignments as $assignment) {
            $key = "fee:$assignment->id";
            if (DB::table('designer_earnings')->where('source_key', $key)->exists()) continue;
            // Work that ended before it was ever booked never was income.
            if (!in_array($assignment->status, ['new', 'accepted', 'approved'], true)) continue;
            Ledger::lock((int) $assignment->designer_id);
            $id = DB::table('designer_earnings')->insertGetId([
                'source_key' => $key, 'designer_id' => $assignment->designer_id, 'kind' => 'fee', 'order_id' => $order->id,
                'job_id' => $assignment->job_id, 'assignment_id' => $assignment->id, 'share_toman' => $assignment->fee_toman,
                'created_at' => now(),
            ]);
            Ledger::post((int) $assignment->designer_id, 'fee', ['pending' => (int) $assignment->fee_toman],
                ['earning_id' => $id, 'entry_key' => "fee:$id"]);
        }
    }

    private function sale(Order $order, object $row): void
    {
        if (in_array($order->status, self::RETURNED, true)) {
            $this->reverse($row);
        } elseif ($row->released_at) {
            // Sending was taken back, so the waiting time never started.
            if (!$order->shipped_at) $this->unrelease($row);
        } elseif ($order->shipped_at && !$row->held_at && $this->releaseAt($row, $order->shipped_at)->lte(now())
            && !($row->studio_work_id && DB::table('studio_works')->where('id', $row->studio_work_id)->lockForUpdate()->value('income_held_at'))) {
            $this->release($row);
        }
    }

    private function fee(object $row): void
    {
        $status = DB::table('design_assignments')->where('id', $row->assignment_id)->lockForUpdate()->value('status');
        if ($status === 'approved') {
            if (!$row->released_at) $this->release($row);
        } elseif (in_array($status, ['new', 'accepted'], true)) {
            if ($row->released_at) $this->unrelease($row);
        } else {
            $this->reverse($row);
        }
    }

    /** Free to withdraw; only a sale pays the registration debt, and only from its own share (F-368). */
    private function release(object $row): void
    {
        $designer = (int) $row->designer_id;
        $share = (int) $row->share_toman;
        $columns = ['earning_id' => $row->id];
        Ledger::post($designer, 'release', ['pending' => -$share, 'available' => $share], $columns + ['entry_key' => "release:$row->id:$row->cycle"]);
        $owed = Ledger::balances($designer, true)['owed'];
        Ledger::recover($designer);
        $left = $share - min($owed, $share);
        $debt = $row->kind === 'sale' ? min($left, Ledger::balances($designer, true)['debt']) : 0;
        if ($debt > 0) {
            Ledger::post($designer, 'debt', ['available' => -$debt, 'debt' => -$debt], $columns + ['entry_key' => "debt:$row->id:$row->cycle"]);
        }
        DB::table('designer_earnings')->where('id', $row->id)->update(['released_at' => now(), 'debt_toman' => $debt]);
    }

    private function unrelease(object $row): void
    {
        $this->takeBack($row, 'unrelease', (int) $row->share_toman);
        DB::table('designer_earnings')->where('id', $row->id)
            ->update(['released_at' => null, 'debt_toman' => 0, 'payout_id' => null, 'cycle' => $row->cycle + 1]);
    }

    /** Once only (F-391): deducted debt returns to the debt, only money already gone is owed. */
    private function reverse(object $row): void
    {
        $key = "reverse:$row->id";
        if ($row->released_at) {
            $this->takeBack($row, 'reversal', 0, $key);
        } else {
            Ledger::post((int) $row->designer_id, 'reversal', ['pending' => -(int) $row->share_toman], ['earning_id' => $row->id, 'entry_key' => $key]);
        }
        DB::table('designer_earnings')->where('id', $row->id)->update(['reversed_at' => now(), 'payout_id' => null]);
    }

    private function takeBack(object $row, string $type, int $pending, ?string $key = null): void
    {
        $designer = (int) $row->designer_id;
        $debt = (int) $row->debt_toman;
        $cash = (int) $row->share_toman - $debt;
        // A request still waiting is withdrawn, so it never asks for money that is no longer there.
        $open = DB::table('designer_payouts')->where('open_designer_id', $designer)->where('status', 'pending')->lockForUpdate()->first();
        if ($open && ((int) $row->payout_id === (int) $open->id || Ledger::balances($designer, true)['available'] < $cash)) {
            Payouts::close($open, 'cancelled', 'یکی از مبلغ‌های این درخواست برگشت خورد.');
        }
        $taken = min($cash, max(0, Ledger::balances($designer, true)['available']));
        Ledger::post($designer, $type, ['pending' => $pending, 'available' => -$taken, 'debt' => $debt, 'owed' => $cash - $taken],
            ['earning_id' => $row->id, 'entry_key' => $key ?? "$type:$row->id:$row->cycle"]);
    }

    private function floor(BigRational $value): int
    {
        return $value->toScale(0, RoundingMode::Down)->toInt();
    }
}
