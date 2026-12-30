<?php

namespace Modules\Catalog\Services\Reports;

use App\Services\MarketplaceSettings;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\Orders\DesignJobs;
use Modules\Catalog\Services\Orders\OrderWorkflow;
use Modules\Catalog\Services\Payment\Gateways;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Website\Contact\Models\Contact;

/** The day of a colleague on one page: the waiting work, the sales so far and what is not set yet (F-375). */
final class AdminDashboard
{
    public function __construct(private readonly Gateways $gateways) {}

    public function for(User $user): array
    {
        return [
            'tasks' => $this->tasks($user),
            'summary' => [
                'today' => $this->summary(TehranPeriod::today(), $user),
                'month' => $this->summary(TehranPeriod::month(), $user),
            ],
            'totals' => [
                'users' => User::where('type', '!=', 'admin')->count(),
                'designers' => User::designers()->where('designer_status', DesignerAccess::APPROVED)->count(),
                'products' => DB::table('products')->where('status', 'published')->whereNull('deleted_at')->count(),
                'orders' => DB::table('orders')->whereNotNull('paid_at')->count(),
            ],
            'setup' => $user->can('settings.view') ? $this->setup() : [],
        ];
    }

    /** How much work waits, by task key, for the counts beside the panel menu (F-373). */
    public function waiting(User $user): array
    {
        return array_column($this->tasks($user), 'count', 'key');
    }

    /** Only the work the colleague may open; late ones first, then the ones with anything to do. */
    private function tasks(User $user): array
    {
        $today = CarbonImmutable::now('Asia/Tehran')->toDateString();
        $orders = fn (array $statuses) => DB::table('orders')->whereNotNull('quote')->whereIn('status', $statuses);
        $late = fn (Builder $query) => $query->where('due_date', '<', $today)->count();
        $tasks = [];
        $add = function (bool $allowed, string $key, string $label, \Closure $count) use (&$tasks) {
            if (!$allowed) return;
            [$total, $overdue, $link] = $count();
            $tasks[] = ['key' => $key, 'label' => $label, 'count' => $total, 'overdue' => $overdue, 'link' => $link];
        };

        $add($user->can('panel.orders.view'), 'review_orders', 'سفارش پرداخت‌شدهٔ منتظر بررسی', function () use ($orders, $late) {
            $paid = $orders(['paid'])->count();

            return [$paid + $orders(['processing'])->count(), $late($orders(['paid', 'processing'])),
                '/grdl-pnl/orders/?status='.($paid ? 'paid' : 'processing')];
        });
        $add($user->can('panel.orders.view'), 'ship_orders', 'سفارش آمادهٔ ارسال', fn () => [
            $orders(['preparing'])->count(), $late($orders(['preparing'])), '/grdl-pnl/orders/?status=preparing',
        ]);
        $add($user->can('panel.custom_orders.view'), 'design', 'طراحی اختصاصی منتظر تماس، ارجاع یا بررسی نسخه', function () {
            $jobs = fn () => DB::table('design_jobs as j')->join('orders as o', 'o.id', 'j.order_id')->whereIn('o.status', DesignJobs::OPEN);
            $waiting = fn () => $jobs()->whereIn('j.state', ['coordination', 'review']);
            // A designer who did not answer or missed the deadline also needs the team.
            $missed = $jobs()->whereIn('j.state', ['assigned', 'designing', 'changes'])->whereExists(fn ($q) => $q->selectRaw('1')
                ->from('design_assignments as a')->whereColumn('a.job_id', 'j.id')->where(fn ($held) => $held
                    ->where(fn ($new) => $new->where('a.status', 'new')->where('a.answer_due', '<', now()))
                    ->orWhere(fn ($work) => $work->where('a.status', 'accepted')->where('a.deadline', '<', now()))))->count();

            return [$waiting()->count() + $missed, $missed, '/grdl-pnl/design-orders/'];
        });
        $add($user->can('panel.payments.view'), 'payment', 'پرداخت نامشخص یا تأیید دیرهنگام', function () {
            $unknown = DB::table('orders')->where('status', 'checking_payment')->count();
            $finance = DB::table('orders')->where('status', 'finance_review')->count();

            return [$unknown + $finance, 0, '/grdl-pnl/payments/?filter='.($unknown || !$finance ? 'unknown' : 'finance')];
        });
        $add($user->can('panel.payments.view'), 'refund', 'بازگشت وجه انجام‌نشده', fn () => [
            DB::table('orders')->where('status', 'refund_due')->count(), 0, '/grdl-pnl/orders/?status=refund_due',
        ]);
        $add($user->can('panel.orders.view'), 'delivery', 'تحویل بی‌پاسخ یا پاسخ «نه»', fn () => [
            DB::table('orders')->where('follow_up', 'open')->count(), 0, '/grdl-pnl/orders/?follow_up=1',
        ]);
        $this->reviews($user, $add);
        $add($user->can('panel.settlements.view'), 'payout', 'درخواست تسویه یا تغییر شبا', function () {
            $payouts = DB::table('designer_payouts')->whereIn('status', ['pending', 'transferring'])->count();
            $banks = DB::table('designer_bank_changes')->where('status', 'pending')->count();

            return [$payouts + $banks, 0, '/grdl-pnl/settlements/'.(!$payouts && $banks ? '?tab=bank-changes' : '')];
        });
        $add($user->can('contact.view'), 'message', 'پیام تازه', fn () => [Contact::unread()->count(), 0, '/grdl-pnl/contact-forms/']);
        $add($user->can('catalog.variants.view'), 'stock', 'موجودی کم یا تمام‌شده', function () {
            $threshold = (int) MarketplaceSettings::read()['values']['low_stock'];

            return [DB::table('catalog_variants as v')->join('product_models as m', 'm.id', 'v.product_model_id')
                ->whereNull('v.source_variant_id')->where('v.is_active', true)->where('v.selection_enabled', true)
                ->where('m.studio_generated', false)->where(fn ($q) => $q->whereNull('m.raw_status')->orWhere('m.raw_status', 'published'))
                ->whereRaw('v.stock <= v.reserved_stock + ?', [$threshold])->count(), 0, '/grdl-pnl/catalog/raw-products/bulk/'];
        });

        usort($tasks, fn ($a, $b) => [$b['overdue'] > 0, $b['count'] > 0] <=> [$a['overdue'] > 0, $a['count'] > 0]);

        return $tasks;
    }

    /** The review queues live on three pages, so each page has its own row and button. */
    private function reviews(User $user, \Closure $add): void
    {
        $limit = (int) MarketplaceSettings::read()['values']['design_review_days'];
        // Anything sent before this moment has waited longer than the promised working days.
        $old = CarbonImmutable::now();
        for ($days = 1; MarketplaceSettings::addWorkingDays($old->subDays($days), $limit)->gt($old); $days++);
        $old = $old->subDays($days)->toDateTimeString();
        $count = function (array $queries) use ($old) {
            $total = $overdue = 0;
            foreach ($queries as [$query, $since]) {
                $total += (clone $query)->count();
                $overdue += $query->where($since, '<', $old)->count();
            }

            return [$total, $overdue];
        };

        $add($user->can('panel.reviews.view'), 'review', 'بررسی‌های منتظر: دیدگاه، پرسش، پروفایل، کالکشن و طرح', function () use ($user, $count) {
            $queues = [
                [DB::table('catalog_reviews')->where('status', 'pending'), 'submitted_at'],
                [DB::table('catalog_questions')->where('status', 'pending'), 'created_at'],
                [DB::table('designer_profile_reviews')->where('status', 'pending'), 'submitted_at'],
                [DB::table('catalog_collections')->where('review_status', 'pending')->whereNull('deleted_at'), 'submitted_at'],
            ];
            if ($user->can('designers.designs.view')) $queues[] = [DB::table('studio_works')->where('status', 'pending_review'), 'submitted_at'];

            return [...$count($queues), '/grdl-pnl/reviews/'];
        });
        $add($user->can('designers.view'), 'seller', 'بررسی‌های منتظر: درخواست طراح شدن', fn () => [
            ...$count([[User::designers()->where('designer_status', DesignerAccess::PENDING)->toBase(), 'updated_at']]), '/grdl-pnl/designers/?status=pending_review',
        ]);
        $add($user->can('designers.products.view'), 'designer_product', 'بررسی‌های منتظر: محصول طراح', fn () => [
            ...$count([[DB::table('products')->where('review_status', 'pending_review')->whereNull('deleted_at'), 'updated_at']]),
            '/grdl-pnl/designers/product-reviews/',
        ]);
    }

    private function summary(TehranPeriod $period, User $user): array
    {
        [$from, $until] = $period->bounds();
        $sold = fn () => DB::table('orders')->whereNotNull('quote')->whereIn('status', OrderWorkflow::STATUSES)
            ->where('paid_at', '>=', $from)->where('paid_at', '<', $until);

        return [
            'orders' => $sold()->count(),
            // Money is for those who may read the reports.
            'sales' => $user->can('panel.reports.view') ? (int) $sold()->sum('total_toman') : null,
            'failed_payments' => DB::table('payment_attempts')->whereIn('status', ['failed', 'cancelled'])
                ->where('created_at', '>=', $from)->where('created_at', '<', $until)->count(),
            'new_users' => User::where('type', '!=', 'admin')->where('created_at', '>=', $from)->where('created_at', '<', $until)->count(),
        ];
    }

    /** What still has to be entered before selling starts (F-419); empty once everything is set. */
    private function setup(): array
    {
        $values = MarketplaceSettings::read()['values'];
        $missing = [];
        $add = function (bool $empty, string $label, string $link) use (&$missing) {
            if ($empty) $missing[] = ['label' => $label, 'link' => $link];
        };
        $models = fn () => ProductModel::publishedRaw()->where('studio_generated', false);
        $add(!$models()->where('price_ready', true)->exists() || $models()->where('price_ready', false)->exists(),
            'جدول قیمت', '/grdl-pnl/catalog/raw-products/prices/');
        $add(!DB::table('shipping_methods')->where('is_active', true)->exists(), 'روش ارسال', '/grdl-pnl/shipping/');
        $add(!$this->gateways->active('fa'), 'درگاه پرداخت', '/grdl-pnl/settings/');
        foreach ([
            'minimum_payout' => 'حداقل تسویه', 'designer_fee' => 'هزینهٔ ثبت‌نام طراح', 'tax_rate' => 'نرخ مالیات',
            'gateway_rate' => 'نرخ درگاه', 'stop_share_percent' => 'توقف نظارتی · سهم طراح از فاکتور',
            'stop_bulk_count' => 'توقف نظارتی · تعداد خرید حجیم', 'stop_multiplier' => 'توقف نظارتی · ضریب',
            'stop_days' => 'توقف نظارتی · روزهای توقف',
        ] as $key => $label) {
            $add($values[$key] === null, $label, '/grdl-pnl/settings/');
        }

        return $missing;
    }
}
