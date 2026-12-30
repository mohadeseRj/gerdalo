<?php

namespace Modules\Catalog\Services\Reports;

use Brick\Math\BigRational;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\Orders\OrderWorkflow;
use Modules\Users\Services\Money\Ledger;

/**
 * The four reports of the panel (F-416). Each is a list of tables with Persian headings, so the page and
 * the Excel file always show the same rows.
 *
 * @phpstan-type Table array{title: string, columns: list<string>, rows: list<list<int|string>>}
 */
final class Reports
{
    public const KINDS = ['sales' => 'فروش', 'finance' => 'مالی', 'designers' => 'طراحان', 'operations' => 'عملیات'];

    /** @return array{tables: list<Table>, warning: ?string} */
    public function build(string $kind, TehranPeriod $period): array
    {
        // One snapshot for all queries, so a payment landing while the report is read never looks like a gap.
        return DB::transaction(fn () => match ($kind) {
            'sales' => $this->sales($period),
            'finance' => $this->finance($period),
            'designers' => $this->designers($period),
            'operations' => $this->operations($period),
        });
    }

    private function sales(TehranPeriod $period): array
    {
        $orders = $this->paidOrders($period)->whereIn('status', OrderWorkflow::STATUSES)->get()->keyBy('id');
        $lines = $this->lines($orders->keys());
        $categories = DB::table('catalog_variants as v')->join('product_models as m', 'm.id', 'v.product_model_id')
            ->join('catalog_categories as c', 'c.id', 'm.category_id')->whereIn('v.id', $lines->pluck('source_variant_id')->unique())
            ->pluck('c.name', 'v.id');
        $type = function (object $line) use ($orders) {
            return match (true) {
                (bool) $orders[$line->order_id]->manual => 'ثبت دستی',
                $line->pack_id !== null => 'طراحی اختصاصی',
                $line->project_id !== null => 'طراحی شخصی',
                $line->design_version_id !== null => 'سفارش مجدد محصول خصوصی',
                default => 'محصول آماده و خام',
            };
        };
        // One row per group: orders, pieces and the amount of the goods.
        $group = fn (\Closure $name) => $lines->groupBy($name)->map(fn (Collection $rows, $key) => [
            (string) $key, $rows->unique('order_id')->count(), (int) $rows->sum('quantity'), (int) $rows->sum('total_toman'),
        ])->sortByDesc(fn ($row) => $row[3])->values()->all();
        $columns = fn (string $first) => [$first, 'تعداد سفارش', 'تعداد کالا', 'مبلغ کالا (تومان)'];
        $quantities = $lines->groupBy('order_id')->map(fn ($rows) => (int) $rows->sum('quantity'));

        return ['warning' => null, 'tables' => [
            ['title' => 'به تفکیک روز', 'columns' => ['روز', 'تعداد سفارش', 'تعداد کالا', 'مبلغ پرداختی (تومان)'],
                'rows' => $orders->groupBy(fn ($order) => TehranPeriod::day($order->paid_at))->sortKeys()
                    ->map(fn (Collection $rows, string $day) => [$this->jalali($day), $rows->count(),
                        (int) $rows->sum(fn ($order) => $quantities[$order->id] ?? 0), (int) $rows->sum('total_toman')])->values()->all()],
            ['title' => 'به تفکیک دسته', 'columns' => $columns('دسته'),
                'rows' => $group(fn ($line) => $categories[$line->source_variant_id] ?? '—')],
            ['title' => 'به تفکیک محصول', 'columns' => $columns('محصول'),
                'rows' => $group(fn ($line) => json_decode($line->label, true)['fa']['name'] ?? '—')],
            ['title' => 'به تفکیک نوع سفارش', 'columns' => $columns('نوع'), 'rows' => $group($type)],
            ['title' => 'به تفکیک کد تخفیف', 'columns' => ['کد', 'تعداد سفارش', 'مبلغ تخفیف (تومان)', 'مبلغ پرداختی (تومان)'],
                'rows' => $this->codes($orders)],
        ]];
    }

    private function codes(Collection $orders): array
    {
        $uses = DB::table('discount_code_uses as u')->join('discount_codes as c', 'c.id', 'u.code_id')
            ->whereIn('u.order_id', $orders->keys())->get(['c.code', 'u.order_id', 'u.amount_toman']);

        return $uses->groupBy('code')->map(fn (Collection $rows, string $code) => [
            $code, $rows->count(), (int) $rows->sum('amount_toman'), (int) $rows->sum(fn ($use) => $orders[$use->order_id]->total_toman),
        ])->values()->all();
    }

    /**
     * Money in and out, split into its parts. The parts of the orders paid in the range have to be what
     * the gateways took in the same range; the orders where they are not are listed with a warning.
     */
    private function finance(TehranPeriod $period): array
    {
        [$from, $until] = $period->bounds();
        $orders = $this->paidOrders($period)->get()->keyBy('id');
        $lines = $this->lines($orders->keys())->groupBy('order_id');
        $names = [
            'production' => 'خالص تولید', 'design' => 'خالص طراحی', 'platform' => 'خالص پلتفرم',
            'packaging' => 'بسته‌بندی', 'variable' => 'مالیات و درگاه',
        ];
        $parts = array_fill_keys(array_keys($names), BigRational::of(0));
        $original = $discount = $shipping = $packs = $code = $unsplit = 0;
        $invoiced = [];
        foreach ($orders as $order) {
            $amounts = json_decode($order->amounts ?? 'null', true);
            if (!$amounts) {
                $unsplit += $invoiced[$order->id] = (int) $order->total_toman;
                continue;
            }
            $goods = 0;
            foreach ($lines[$order->id] ?? [] as $line) {
                foreach (json_decode($line->pricing, true)['exact'] ?? [] as $key => $value) {
                    $parts[$key] = $parts[$key]->plus(BigRational::of($value)->multipliedBy($line->quantity));
                }
                $original += (int) $line->original_toman;
                $discount += (int) $line->original_toman - (int) $line->total_toman;
                $goods += (int) $line->total_toman;
            }
            $extra = (int) ($amounts['packs'] ?? 0) + (int) ($amounts['urgent'] ?? 0);
            $shipping += (int) $amounts['shipping'];
            $packs += $extra;
            $code += (int) $amounts['code_discount'];
            $invoiced[$order->id] = $goods + $extra + (int) $amounts['shipping'] - (int) $amounts['code_discount'];
        }
        $parts = array_map(fn (BigRational $value) => $value->toScale(0, RoundingMode::HalfUp)->toInt(), $parts);

        $money = $this->money($from, $until);
        $refunded = DB::table('orders')->where('status', 'refunded')->whereBetween('refunded_at', [$period->days()[0], $period->days()[1].' 23:59:59']);
        $refunds = (int) (clone $refunded)->sum('refund_toman');
        $paid = array_sum($money);
        $total = array_sum($invoiced);

        $different = [];
        foreach (array_unique([...array_keys($money), ...array_keys($invoiced)]) as $id) {
            $gap = ($money[$id] ?? 0) - ($invoiced[$id] ?? 0);
            if ($gap) $different[] = [$id, $money[$id] ?? 0, $invoiced[$id] ?? 0, $gap];
        }

        $rows = [];
        foreach ($names as $key => $name) $rows[] = [$name, $parts[$key]];
        $rows = [...$rows,
            ['گرد کردن', $original - array_sum($parts)],
            ['ارسال', $shipping], ['پک طراحی و فوریت', $packs],
            ['تخفیف محصول', -$discount], ['کد تخفیف', -$code],
        ];
        if ($unsplit) $rows[] = ['سفارش بدون ریز مبلغ', $unsplit];
        $rows = [...$rows, ['جمع اقلام سفارش‌ها', $total], ['بازگشت وجه', -$refunds], ['خالص پس از بازگشت', $total - $refunds]];

        $tables = [
            ['title' => 'تطبیق', 'columns' => ['شرح', 'مبلغ (تومان)'], 'rows' => [
                ['پرداخت‌های موفق', $paid], ['بازگشت وجه', $refunds], ['پرداخت‌ها منهای بازگشت‌ها', $paid - $refunds],
                ['اختلاف با اقلام سفارش‌ها', $paid - $total],
            ]],
            ['title' => 'تفکیک مبلغ', 'columns' => ['بخش', 'مبلغ (تومان)'], 'rows' => $rows],
        ];
        if ($different) {
            usort($different, fn ($a, $b) => $a[0] <=> $b[0]);
            $tables[] = ['title' => 'سفارش‌های دارای اختلاف', 'columns' => ['شمارهٔ سفارش', 'دریافتی (تومان)', 'اقلام (تومان)', 'اختلاف (تومان)'],
                'rows' => $different];
        }

        return ['tables' => $tables, 'warning' => $different
            ? 'جمع پرداخت‌های موفق با اقلام سفارش‌ها برابر نیست. سفارش‌های دارای اختلاف را بررسی کنید.' : null];
    }

    /** @return array<int, int> toman the gateways took in the range, by order */
    private function money(string $from, string $until): array
    {
        $money = [];
        DB::table('payment_attempts')->whereIn('status', ['paid', 'mismatch'])
            ->where('result_at', '>=', $from)->where('result_at', '<', $until)->orderBy('id')
            ->get(['order_id', 'amount_toman', 'reported_amount', 'reported_unit'])
            ->each(function ($attempt) use (&$money) {
                $money[$attempt->order_id] = ($money[$attempt->order_id] ?? 0) + match (true) {
                    $attempt->reported_amount === null => (int) $attempt->amount_toman,
                    $attempt->reported_unit === 'IRT' => (int) $attempt->reported_amount,
                    default => intdiv((int) $attempt->reported_amount, 10),
                };
            });

        return $money;
    }

    private function designers(TehranPeriod $period): array
    {
        [$from, $until] = $period->bounds();
        $earnings = DB::table('designer_earnings as e')->leftJoin('order_lines as l', 'l.id', 'e.order_line_id')
            ->where('e.created_at', '>=', $from)->where('e.created_at', '<', $until)->whereNull('e.reversed_at')
            ->get(['e.designer_id', 'e.quantity', 'e.share_toman', 'l.total_toman'])->groupBy('designer_id');
        $settled = DB::table('designer_payouts')->where('status', 'paid')->where('closed_at', '>=', $from)->where('closed_at', '<', $until)
            ->groupBy('designer_id')->selectRaw('designer_id, SUM(amount_toman) as total')->pluck('total', 'designer_id');
        $ids = $earnings->keys()->merge($settled->keys())
            ->merge(DB::table('seller_registration_debts')->where('remaining_toman', '>', 0)->pluck('user_id'))
            ->map(fn ($id) => (int) $id)->unique()->sort()->values();
        // The same name the panel lists a designer by: the studio's Persian name, else the account's.
        $accounts = DB::table('users')->whereIn('id', $ids)->get(['id', 'first_name', 'last_name'])->keyBy('id');
        $studios = DB::table('content_translations')->where('locale', 'fa')->whereIn('designer_id', $ids)->pluck('name', 'designer_id');

        return ['warning' => null, 'tables' => [[
            'title' => 'طراحان',
            'columns' => ['طراح', 'تعداد فروش', 'مبلغ فروش (تومان)', 'سهم خالص (تومان)', 'تسویهٔ بازه (تومان)',
                'بدهی ثبت‌نام (تومان)', 'قابل تسویه (تومان)'],
            'rows' => $ids->map(function (int $id) use ($earnings, $settled, $accounts, $studios) {
                $rows = $earnings[$id] ?? collect();
                $balance = Ledger::balances($id);
                $user = $accounts[$id] ?? null;

                return [($studios[$id] ?? null) ?: trim($user?->first_name.' '.$user?->last_name) ?: "طراح $id",
                    (int) $rows->sum('quantity'), (int) $rows->sum('total_toman'), (int) $rows->sum('share_toman'),
                    (int) ($settled[$id] ?? 0), $balance['debt'], $balance['available']];
            })->all(),
        ]]];
    }

    private function operations(TehranPeriod $period): array
    {
        $orders = $this->paidOrders($period)->get();
        $approved = DB::table('order_events')->whereIn('order_id', $orders->pluck('id'))->where('to_status', 'preparing')
            ->orderByDesc('id')->pluck('created_at', 'order_id');
        $hours = fn (?string $start, ?string $end) => $start && $end
            ? max(0, CarbonImmutable::parse($start)->diffInMinutes(CarbonImmutable::parse($end), false) / 60) : null;
        $average = function (string $label, Collection $values) {
            $values = $values->filter(fn ($value) => $value !== null);

            return [$label, $values->count(), $values->count() ? (int) round($values->avg()) : '—'];
        };
        $today = CarbonImmutable::now('Asia/Tehran')->toDateString();
        $late = $orders->filter(function ($order) use ($today) {
            if (!$order->due_date || !in_array($order->status, OrderWorkflow::STATUSES, true)) return false;

            return substr($order->due_date, 0, 10) < ($order->shipped_at ? TehranPeriod::day($order->shipped_at) : $today);
        });
        [$from, $until] = $period->bounds();
        $reasons = DB::table('orders')->whereNotNull('cancel_reason')
            ->whereExists(fn ($q) => $q->selectRaw('1')->from('order_events')->whereColumn('order_id', 'orders.id')
                ->where('type', 'cancel')->where('order_events.created_at', '>=', $from)->where('order_events.created_at', '<', $until))
            ->pluck('cancel_reason')->countBy()->sortDesc();

        return ['warning' => null, 'tables' => [
            ['title' => 'زمان‌ها', 'columns' => ['مرحله', 'تعداد سفارش', 'میانگین (ساعت)'], 'rows' => [
                $average('بررسی (پرداخت تا تأیید چاپ)', $orders->map(fn ($o) => $hours($o->paid_at, $approved[$o->id] ?? null))),
                $average('آماده‌سازی (تأیید تا ارسال)', $orders->map(fn ($o) => $hours($approved[$o->id] ?? null, $o->shipped_at))),
                $average('ارسال (ارسال تا تحویل)', $orders->map(fn ($o) => $hours($o->shipped_at, $o->delivered_at))),
            ]],
            ['title' => 'سفارش‌های دیرشده', 'columns' => ['شمارهٔ سفارش', 'روز وعده‌داده‌شده', 'روز ارسال'],
                'rows' => $late->sortBy('id')->map(fn ($o) => [(int) $o->id, $this->jalali(substr($o->due_date, 0, 10)),
                    $o->shipped_at ? $this->jalali(TehranPeriod::day($o->shipped_at)) : 'ارسال نشده'])->values()->all()],
            ['title' => 'دلیل‌های لغو', 'columns' => ['دلیل', 'تعداد'],
                'rows' => $reasons->map(fn ($count, $reason) => [(string) $reason, $count])->values()->all()],
        ]];
    }

    private function paidOrders(TehranPeriod $period): \Illuminate\Database\Query\Builder
    {
        [$from, $until] = $period->bounds();

        return DB::table('orders')->whereNotNull('quote')->where('paid_at', '>=', $from)->where('paid_at', '<', $until);
    }

    private function lines(Collection $orders): Collection
    {
        return DB::table('order_lines')->whereIn('order_id', $orders)->orderBy('id')->get();
    }

    private function jalali(string $day): string
    {
        $format = new \IntlDateFormatter('en_US@calendar=persian', \IntlDateFormatter::NONE, \IntlDateFormatter::NONE,
            'UTC', \IntlDateFormatter::TRADITIONAL, 'yyyy/MM/dd');

        return $format->format(new \DateTimeImmutable($day, new \DateTimeZone('UTC')));
    }
}
