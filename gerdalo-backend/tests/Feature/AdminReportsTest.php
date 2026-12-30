<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Auth\Models\Permission;
use Modules\Auth\Models\Role;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Tests\TestCase;

/** Step 36: the dashboard of the day and the four reports (F-375, F-416, F-424). */
final class AdminReportsTest extends TestCase
{
    use RefreshDatabase;

    private const REPORTS = '/api/v1/admin/reports';

    protected function setUp(): void
    {
        parent::setUp();
        // Wednesday 30 December 2026, 12:00 in Tehran.
        $this->travelTo(Carbon::parse('2026-12-30 08:30:00'));
    }

    private function user(array $data = []): User
    {
        $user = User::create(['first_name' => 'A', 'last_name' => 'B', 'type' => 'customer', 'is_active' => true,
            'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        if ($data) $user->forceFill($data)->save();

        return $user;
    }

    private function admin(string $role, string ...$permissions): User
    {
        $user = $this->user(['type' => 'admin']);
        $role = Role::firstOrCreate(['name' => $role, 'guard_name' => 'api'], ['display_name' => $role]);
        foreach ($permissions as $name) {
            $role->givePermissionTo(Permission::firstOrCreate(['name' => $name, 'guard_name' => 'api'],
                ['display_name' => $name, 'group' => 'test']));
        }
        $user->assignRole($role);

        return $user;
    }

    /** A paid order of 130,000: goods 100,000 (two shares), shipping 50,000 and a code of 20,000. */
    private function order(string $status = 'paid', array $columns = [], int $taken = 130000): Order
    {
        $order = new Order;
        $order->forceFill($columns + [
            'user_id' => $this->user()->id, 'status' => $status, 'total_toman' => 130000, 'quote' => Str::random(20),
            'paid_at' => now(), 'due_date' => '2027-01-05', 'snapshot' => ['delivery' => ['kind' => 'post']],
            'amounts' => ['goods' => 100000, 'original' => 100000, 'product_discount' => 0, 'code_discount' => 20000,
                'shipping' => 50000, 'payable' => 130000],
        ])->save();
        $category = DB::table('catalog_categories')->value('id') ?? DB::table('catalog_categories')
            ->insertGetId(['name' => 'ماگ', 'slug' => 'mugs', 'is_active' => true]);
        $model = DB::table('product_models')->insertGetId(['category_id' => $category, 'name' => 'm', 'slug' => Str::random(8)]);
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model, 'sku' => Str::random(8),
            'price_toman' => 100000, 'stock' => 100, 'is_active' => true, 'selection_enabled' => true]);
        DB::table('order_lines')->insert(['order_id' => $order->id, 'cart_line_id' => Str::uuid(), 'variant_id' => $variant,
            'source_variant_id' => $variant, 'label' => json_encode(['fa' => ['name' => 'ماگ نمونه']]), 'quantity' => 1,
            'unit_toman' => 100000, 'original_toman' => 100000, 'total_toman' => 100000, 'pricing' => json_encode([
                'exact' => ['production' => '60000', 'design' => '20000', 'platform' => '10000', 'packaging' => '2000', 'variable' => '8000'],
            ])]);
        if ($taken) {
            DB::table('payment_attempts')->insert(['order_id' => $order->id, 'gateway' => 'test', 'token' => Str::random(30),
                'amount_toman' => $taken, 'amounts' => '{}', 'status' => 'paid', 'result_at' => now(),
                'created_at' => now(), 'updated_at' => now()]);
        }

        return $order;
    }

    private function report(string $kind, string $from = '2026-12-01', string $to = '2026-12-30')
    {
        return $this->getJson(self::REPORTS."/$kind?from=$from&to=$to");
    }

    private function rows($response, string $title): array
    {
        $table = collect($response->json('tables'))->firstWhere('title', $title);

        return collect($table['rows'] ?? [])->mapWithKeys(fn ($row) => [$row[0] => $row[1] ?? null])->all();
    }

    public function test_the_money_report_equals_the_successful_payments_less_the_returns_and_warns_otherwise(): void
    {
        $this->order();
        $this->order('refunded', ['refunded_at' => '2026-12-30', 'refund_toman' => 40000]);
        $this->actingAs($this->admin('finance', 'panel.reports.view'), 'api');

        $report = $this->report('finance')->assertOk()->assertJsonPath('warning', null);
        $match = $this->rows($report, 'تطبیق');
        self::assertSame(260000, $match['پرداخت‌های موفق']);
        self::assertSame(220000, $match['پرداخت‌ها منهای بازگشت‌ها']);
        self::assertSame(0, $match['اختلاف با اقلام سفارش‌ها']);
        $parts = $this->rows($report, 'تفکیک مبلغ');
        self::assertSame(120000, $parts['خالص تولید']);
        self::assertSame(40000, $parts['خالص طراحی']);
        self::assertSame(16000, $parts['مالیات و درگاه']);
        self::assertSame(-40000, $parts['کد تخفیف']);
        self::assertSame(220000, $parts['خالص پس از بازگشت']);

        // The gateway took more than the order was for.
        $wrong = $this->order(taken: 150000);
        $report = $this->report('finance')->assertOk();
        self::assertNotNull($report->json('warning'));
        self::assertSame(20000, $this->rows($report, 'تطبیق')['اختلاف با اقلام سفارش‌ها']);
        $table = collect($report->json('tables'))->firstWhere('title', 'سفارش‌های دارای اختلاف');
        self::assertSame([[$wrong->id, 150000, 130000, 20000]], $table['rows']);
    }

    public function test_the_money_report_is_closed_to_other_roles_through_the_api_too(): void
    {
        $this->order();
        $this->actingAs($this->admin('support', 'panel.reports.view', 'panel.reports.export'), 'api');
        $this->report('finance')->assertForbidden();
        $this->get(self::REPORTS.'/finance/export?from=2026-12-01&to=2026-12-30', ['Accept' => 'application/json'])->assertForbidden();
        self::assertSame(['sales', 'designers', 'operations'], array_column($this->getJson(self::REPORTS)->json('kinds'), 'key'));
        $this->report('sales')->assertOk();

        $this->actingAs($this->admin('product-content', 'dashboard.view'), 'api');
        $this->report('sales')->assertForbidden();
        $this->actingAs($this->user(), 'api');
        $this->report('finance')->assertForbidden();

        $this->actingAs($this->admin('super-admin', 'panel.reports.view'), 'api');
        $this->report('finance')->assertOk();
    }

    public function test_every_report_keeps_to_the_range_and_can_be_downloaded(): void
    {
        $this->order('delivered', ['shipped_at' => now(), 'delivered_at' => now(), 'due_date' => '2026-12-29']);
        $this->actingAs($this->admin('super-admin', 'panel.reports.view', 'panel.reports.export'), 'api');

        self::assertSame(['1405/10/09' => 1], $this->rows($this->report('sales'), 'به تفکیک روز'));
        self::assertSame(['ماگ' => 1], $this->rows($this->report('sales'), 'به تفکیک دسته'));
        self::assertSame([], $this->rows($this->report('sales', '2026-11-01', '2026-11-30'), 'به تفکیک روز'));
        self::assertCount(1, collect($this->report('operations')->json('tables'))->firstWhere('title', 'سفارش‌های دیرشده')['rows']);
        $this->report('designers')->assertOk();
        $this->report('sales', '2026-12-30', '2026-12-01')->assertUnprocessable();
        foreach (['sales', 'finance', 'designers', 'operations'] as $kind) {
            $file = $this->get(self::REPORTS."/$kind/export?from=2026-12-01&to=2026-12-30")->assertOk()->baseResponse->getFile();
            $zip = new \ZipArchive;
            self::assertTrue($zip->open($file->getPathname()));
            self::assertNotFalse(simplexml_load_string($zip->getFromName('xl/worksheets/sheet1.xml')));
            $zip->close();
        }
    }

    public function test_the_designers_report_names_each_designer(): void
    {
        // SQLite reads an unknown quoted column as a string, so the names themselves have to be compared.
        $plain = $this->user(['first_name' => 'سارا', 'last_name' => 'رضایی']);
        $studio = $this->user();
        DB::table('content_translations')->insert(['entity_type' => 'designer', 'designer_id' => $studio->id, 'locale' => 'fa',
            'status' => 'published', 'name' => 'استودیو نیلوفر', 'slug' => 'niloufar']);
        foreach ([$plain, $studio] as $designer) {
            DB::table('seller_registration_debts')->insert(['user_id' => $designer->id, 'amount_toman' => 5000,
                'remaining_toman' => 5000, 'created_at' => now()]);
        }
        $this->actingAs($this->admin('super-admin', 'panel.reports.view'), 'api');

        self::assertSame(['سارا رضایی', 'استودیو نیلوفر'],
            array_keys($this->rows($this->report('designers')->assertOk(), 'طراحان')));
    }

    public function test_the_dashboard_counts_the_waiting_work_puts_late_first_and_lists_what_is_not_set(): void
    {
        $this->order('paid');
        $this->order('preparing', ['due_date' => '2026-12-28']);
        $this->order('refund_due');
        $this->order('shipped', ['follow_up' => 'open']);
        DB::table('contacts')->insert(['name' => 'x', 'body' => 'y', 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($this->admin('super-admin', 'dashboard.view', 'panel.orders.view', 'panel.custom_orders.view',
            'panel.payments.view', 'panel.reviews.view', 'designers.view', 'designers.products.view', 'panel.settlements.view',
            'contact.view', 'catalog.variants.view', 'panel.reports.view', 'settings.view'), 'api');

        $data = $this->getJson('/api/v1/admin/dashboard')->assertOk()->json();
        $tasks = collect($data['tasks'])->keyBy('key');
        foreach (['review_orders', 'ship_orders', 'design', 'payment', 'refund', 'delivery', 'review', 'payout', 'message', 'stock'] as $key) {
            self::assertTrue($tasks->has($key), $key);
        }
        self::assertSame('ship_orders', $data['tasks'][0]['key']);
        self::assertSame([1, 1], [$tasks['ship_orders']['count'], $tasks['ship_orders']['overdue']]);
        self::assertSame(1, $tasks['review_orders']['count']);
        self::assertSame(1, $tasks['refund']['count']);
        self::assertSame(1, $tasks['delivery']['count']);
        self::assertSame(1, $tasks['message']['count']);
        // Four variants with a stock of 100 are not low; five left is (D-15).
        self::assertSame(0, $tasks['stock']['count']);
        DB::table('catalog_variants')->limit(1)->update(['stock' => 5]);
        self::assertSame(1, collect($this->getJson('/api/v1/admin/dashboard')->json('tasks'))->firstWhere('key', 'stock')['count']);
        self::assertSame(390000, $data['summary']['today']['sales']);
        self::assertSame(3, $data['summary']['month']['orders']);
        self::assertContains('حداقل تسویه', array_column($data['setup'], 'label'));

        $this->actingAs($this->admin('orders-only', 'dashboard.view', 'panel.orders.view'), 'api');
        $data = $this->getJson('/api/v1/admin/dashboard')->assertOk()->json();
        self::assertEqualsCanonicalizing(['review_orders', 'ship_orders', 'delivery'], array_column($data['tasks'], 'key'));
        self::assertNull($data['summary']['today']['sales']);
        self::assertSame([], $data['setup']);
    }

    public function test_the_menu_counts_the_waiting_work_of_each_group_for_those_who_may_open_it(): void
    {
        $this->order('paid');
        $this->order('preparing');
        $this->order('refund_due');
        $this->actingAs($this->admin('orders-only', 'dashboard.view', 'panel.orders.view'), 'api');

        $this->getJson('/api/fa/v1/website/menu-badges')->assertOk()
            ->assertJsonPath('data.orders', 2)->assertJsonPath('data.settlements', 0);

        // The unpaid refund belongs to whoever may open the payments.
        $this->actingAs($this->admin('orders-money', 'dashboard.view', 'panel.orders.view', 'panel.payments.view'), 'api');
        $this->getJson('/api/fa/v1/website/menu-badges')->assertOk()->assertJsonPath('data.orders', 3);
    }

    public function test_the_setup_list_is_gone_once_everything_is_entered(): void
    {
        $values = json_decode(DB::table('marketplace_settings')->value('values'), true);
        DB::table('marketplace_settings')->update(['values' => json_encode($values + [
            'minimum_payout' => 1, 'designer_fee' => 1, 'tax_rate' => '10', 'gateway_rate' => '1', 'stop_share_percent' => '50',
            'stop_bulk_count' => 1, 'stop_multiplier' => '3', 'stop_days' => 7,
        ])]);
        $category = DB::table('catalog_categories')->insertGetId(['name' => 'c', 'slug' => 'c', 'is_active' => true]);
        DB::table('product_models')->insert(['category_id' => $category, 'name' => 'm', 'slug' => 'm', 'raw_status' => 'published', 'price_ready' => true]);
        DB::table('shipping_methods')->insert(['kind' => 'post', 'name_fa' => 'پست', 'name_en' => 'Post', 'cost' => 1, 'days_min' => 1, 'days_max' => 2]);
        $this->actingAs($this->admin('super-admin', 'dashboard.view', 'settings.view'), 'api');

        $this->getJson('/api/v1/admin/dashboard')->assertOk()->assertJsonPath('setup', []);
    }
}
