<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\PriceEngine;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Modules\Users\Services\Money\Earnings;
use Modules\Users\Services\Money\Ledger;
use Tests\Support\CreatesPanelAccounts;
use Tests\TestCase;

/** Step 29: every toman of a designer's share from the sale to the transfer (F-348 to F-353, F-366 to F-370, F-408). */
final class DesignerMoneyTest extends TestCase
{
    use CreatesPanelAccounts, RefreshDatabase;

    private const EARNINGS = '/api/fa/v1/designer/earnings';

    private const PANEL = '/api/v1/admin/settlements';

    private const IBAN = 'IR062960000000100324200001';

    private const OTHER_IBAN = 'IR820540102680020817909002';

    private int $variant;

    private int $ibans = 0;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2026-12-29 08:30:00'));
        config(['services.sms_demo_code' => '123456']);
        $category = Category::create(['slug' => 'mugs', 'name' => 'mugs', 'is_active' => true]);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => 'mug', 'slug' => 'mug']);
        $this->variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => 'mug-1',
            'price_toman' => 100000, 'stock' => 99, 'is_active' => true, 'selection_enabled' => true]);
    }

    private function settings(array $values): void
    {
        $row = DB::table('marketplace_settings')->where('id', 1)->first();
        DB::table('marketplace_settings')->where('id', 1)->update(['values' => json_encode($values + json_decode($row->values, true))]);
    }

    /** A designer with an approved bank account from the application and, optionally, a registration debt. */
    private function designer(int $debt = 0, string $iban = self::IBAN): User
    {
        $user = $this->panelAccount(acceptedTerms: true);
        $user->forceFill(['phone' => '0912'.random_int(1000000, 9999999)])->save();
        DB::table('seller_requests')->insert(['user_id' => $user->id, 'submitted_at' => now(), 'created_at' => now(), 'updated_at' => now(),
            'payload' => Crypt::encryptString(json_encode(['iban' => $iban, 'card' => '6037991234567893', 'holder' => 'Nima']))]);
        if ($debt) {
            DB::table('seller_registration_debts')->insert(['user_id' => $user->id, 'amount_toman' => $debt,
                'remaining_toman' => $debt, 'created_at' => now()]);
        }

        return $user;
    }

    private function admin(string ...$permissions): User
    {
        $admin = User::create(['first_name' => 'Panel', 'last_name' => 'Finance', 'type' => 'admin', 'user_type' => 'Admin',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('x')]);
        $admin->givePermissionTo($permissions ?: ['panel.settlements.view', 'panel.settlements.update',
            'panel.settlements.approve', 'panel.iban.view', 'panel.orders.view', 'panel.orders.update', 'panel.orders.approve']);

        return $admin;
    }

    private function as(User $user): static
    {
        return $this->actingAs($user, 'api');
    }

    /**
     * A paid order of one mug carrying a design. The design tier is $tier toman and the designers get it by
     * $weights (of 10,000).
     */
    private function sale(array $weights, int $tier, int $quantity = 1, int $factor = 100, int $goods = 1000000): Order
    {
        $buyer = User::create(['first_name' => 'Buyer', 'last_name' => 'B', 'type' => 'customer', 'is_active' => true,
            'email' => Str::uuid().'@example.test', 'password' => bcrypt('x')]);
        $order = new Order;
        $order->forceFill(['user_id' => $buyer->id, 'status' => 'paid', 'total_toman' => $goods, 'quote' => Str::random(40),
            'paid_at' => now(), 'amounts' => ['goods' => $goods, 'payable' => $goods],
            'snapshot' => ['recipient' => ['name' => 'B', 'phone' => null], 'address' => [], 'code' => null,
                'delivery' => ['method_id' => 1, 'kind' => 'courier', 'name' => ['fa' => 'پیک', 'en' => 'Courier'], 'date' => null, 'slot' => null]],
        ])->save();
        $rate = fn (int $amount) => [['from' => 1, 'amount' => $amount]];
        DB::table('order_lines')->insert(['order_id' => $order->id, 'cart_line_id' => (string) Str::uuid(), 'variant_id' => $this->variant,
            'source_variant_id' => $this->variant, 'quantity' => $quantity, 'unit_toman' => 1, 'original_toman' => 1, 'total_toman' => $goods,
            'label' => json_encode(['fa' => ['name' => 'ماگ'], 'en' => ['name' => 'Mug']]),
            'pricing' => json_encode(['row' => ['model' => 1, 'addition' => 0, 'print' => [],
                'table' => ['production' => $rate(100000), 'design' => $rate($tier), 'platform' => $rate(0), 'packaging' => $rate(0),
                    'factor' => 100, 'rate' => 0, 'include_print' => false],
                'designs' => [501 => ['factor' => $factor, 'partners' => $weights]]]])]);
        app(Earnings::class)->sync($order->id);

        return $order;
    }

    private function ship(Order $order): void
    {
        foreach ([['start', 'paid'], ['approve', 'processing'], ['ship', 'preparing']] as [$action, $from]) {
            $this->act($order, $action, $from);
        }
    }

    private function act(Order $order, string $action, string $from): void
    {
        $this->as($this->admin())->postJson("/api/v1/admin/orders/$order->id/actions",
            ['action' => $action, 'from' => $from, 'reason' => 'اصلاح وضعیت'])->assertOk();
    }

    /** Sent, and the fifteen days are over. */
    private function release(Order $order): void
    {
        $this->ship($order);
        $this->travel(15)->days();
        app(Earnings::class)->sweep();
    }

    private function assertMoney(User $designer, array $expected): void
    {
        $this->assertEquals($expected, array_intersect_key(Ledger::balances($designer->id), $expected));
    }

    public function test_the_four_sales_of_the_debt_table_leave_the_stated_balances(): void
    {
        $partner = $this->designer(100000);
        $owner = $this->designer();
        foreach ([[65000, 0], [30000, 0], [0, 5000], [0, 40000]] as [$debt, $available]) {
            $this->release($this->sale([$partner->id => 7000, $owner->id => 3000], 50000));
            $this->assertMoney($partner, ['pending' => 0, 'available' => $available, 'debt' => $debt]);
        }
        // Only the seller's own share pays the debt; the other partner's is untouched.
        $this->assertMoney($owner, ['available' => 60000, 'debt' => 0]);
        $this->assertSame([35000, 35000, 30000, 0], DB::table('designer_earnings')->where('designer_id', $partner->id)
            ->orderBy('id')->pluck('debt_toman')->map(fn ($v) => (int) $v)->all());
    }

    public function test_a_share_waits_from_payment_until_fifteen_days_after_sending(): void
    {
        $designer = $this->designer();
        $order = $this->sale([$designer->id => 10000], 100000);
        $this->assertMoney($designer, ['pending' => 100000, 'available' => 0]);
        $this->travel(40)->days();
        app(Earnings::class)->sweep();
        $this->assertMoney($designer, ['pending' => 100000, 'available' => 0]);
        $this->ship($order);
        $this->travel(15)->days();
        $this->travel(-1)->minutes();
        app(Earnings::class)->sweep();
        $this->assertMoney($designer, ['pending' => 100000, 'available' => 0]);
        $this->travel(1)->minutes();
        // The studio does not wait for the schedule.
        $this->as($designer)->getJson(self::EARNINGS)->assertOk()->assertJsonPath('balances.available', 100000)
            ->assertJsonPath('rows.data.0.status', 'available')->assertJsonPath('rows.data.0.share', 100000)
            ->assertJsonPath('rows.data.0.shown', 100000)->assertJsonPath('rows.data.0.product.en.name', 'Mug');
        // Running again changes nothing.
        app(Earnings::class)->sync($order->id);
        app(Earnings::class)->sweep();
        $this->assertMoney($designer, ['pending' => 0, 'available' => 100000]);
        $this->assertSame(2, DB::table('designer_ledger')->count());
    }

    public function test_a_return_gives_the_debt_back_and_owes_only_what_was_paid(): void
    {
        $this->settings(['minimum_payout' => 1000]);
        $designer = $this->designer(70000);
        $order = $this->sale([$designer->id => 10000], 100000);
        $this->release($order);
        $this->assertMoney($designer, ['available' => 30000, 'debt' => 0]);
        $id = $this->as($designer)->postJson(self::EARNINGS.'/payouts', ['amount' => 30000])->assertCreated()->json('id');
        $admin = $this->admin();
        $this->as($admin)->postJson(self::PANEL."/payouts/$id/start")->assertOk();
        $this->postJson(self::PANEL."/payouts/$id/paid", ['date' => now()->toDateString(), 'tracking' => '۱۲۳۴'])->assertOk();
        $this->assertMoney($designer, ['available' => 0, 'paid' => 30000]);

        $this->act($order, 'back', 'shipped');
        $this->as($admin)->postJson("/api/v1/admin/orders/$order->id/cancel", ['from' => 'preparing', 'reason' => 'مرجوعی', 'restock' => false])->assertOk();

        $this->assertMoney($designer, ['pending' => 0, 'available' => 0, 'paid' => 30000, 'debt' => 70000, 'owed' => 30000]);
        $this->as($designer)->getJson(self::EARNINGS)->assertOk()->assertJsonPath('rows.data.0.status', 'reversed');
        // Once only, however often the order is looked at again.
        app(Earnings::class)->sync($order->id);
        $this->assertMoney($designer, ['debt' => 70000, 'owed' => 30000]);

        $this->release($this->sale([$designer->id => 10000], 200000));
        $this->assertMoney($designer, ['available' => 100000, 'debt' => 0, 'owed' => 0, 'paid' => 30000]);
    }

    public function test_cancelling_before_sending_returns_the_waiting_share_only(): void
    {
        $designer = $this->designer(50000);
        $order = $this->sale([$designer->id => 10000], 100000);
        $this->as($this->admin())->postJson("/api/v1/admin/orders/$order->id/cancel",
            ['from' => 'paid', 'reason' => 'لغو', 'restock' => true])->assertOk();
        $this->assertMoney($designer, ['pending' => 0, 'available' => 0, 'debt' => 50000, 'owed' => 0]);
        $this->travel(60)->days();
        app(Earnings::class)->sweep();
        $this->assertMoney($designer, ['available' => 0]);
    }

    public function test_the_shares_of_two_partners_and_two_designs_follow_the_invoice_sheet(): void
    {
        $first = $this->designer();
        $second = $this->designer(0, self::OTHER_IBAN);
        $this->sale([$first->id => 7000, $second->id => 3000], 13440000);
        $this->assertMoney($first, ['pending' => 9408000]);
        $this->assertMoney($second, ['pending' => 4032000]);

        // Two independent designs on one unit each count with their own tier and factor (F-463).
        $rate = [['from' => 1, 'amount' => 100], ['from' => 10, 'amount' => 60]];
        $row = fn (array $designs, int $quantity) => ['model' => 1, 'quantity' => $quantity,
            'table' => ['design' => $rate], 'designs' => $designs];
        $nets = (new PriceEngine)->designNets([
            $row([1 => ['factor' => 100], 2 => ['factor' => 300]], 4), $row([1 => ['factor' => 100]], 6),
        ]);
        $this->assertSame(['60', '300', '60'], array_map(fn ($net) => (string) $net->simplified(), [$nets[0][1], $nets[0][2], $nets[1][1]]));
    }

    public function test_fractions_are_never_rounded_up_into_more_than_the_share(): void
    {
        $a = $this->designer();
        $b = $this->designer(0, self::OTHER_IBAN);
        $this->sale([$a->id => 3333, $b->id => 6667], 1000);
        $this->assertMoney($a, ['pending' => 333]);
        $this->assertMoney($b, ['pending' => 666]);
    }

    public function test_one_open_request_for_the_whole_balance_from_the_minimum(): void
    {
        $designer = $this->designer();
        $this->release($this->sale([$designer->id => 10000], 105000));
        $this->as($designer)->getJson(self::EARNINGS)->assertOk()->assertJsonPath('payout.blocked', 'no_minimum');
        $this->settings(['minimum_payout' => 200000]);
        $this->getJson(self::EARNINGS)->assertOk()->assertJsonPath('payout.blocked', 'below_minimum')
            ->assertJsonPath('payout.minimum', 200000)->assertJsonPath('bank.iban', '0001');
        $this->postJson(self::EARNINGS.'/payouts', ['amount' => 105000])->assertStatus(409)->assertJsonPath('code', 'below_minimum');
        $this->settings(['minimum_payout' => 100000]);
        $this->postJson(self::EARNINGS.'/payouts', ['amount' => 50000])->assertStatus(409)->assertJsonPath('code', 'amount_changed');
        $id = $this->postJson(self::EARNINGS.'/payouts', ['amount' => 105000])->assertCreated()->json('id');
        // The same button pressed again is the same request.
        $this->assertSame($id, $this->postJson(self::EARNINGS.'/payouts', ['amount' => 105000])->assertCreated()->json('id'));
        $this->assertMoney($designer, ['available' => 0, 'settling' => 105000]);
        $this->assertSame(1, DB::table('designer_payouts')->count());

        $this->deleteJson(self::EARNINGS."/payouts/$id")->assertOk();
        $this->deleteJson(self::EARNINGS."/payouts/$id")->assertOk();
        $this->assertMoney($designer, ['available' => 105000, 'settling' => 0]);

        $second = $this->postJson(self::EARNINGS.'/payouts', ['amount' => 105000])->assertCreated()->json('id');
        $admin = $this->admin();
        $this->as($admin)->getJson(self::PANEL.'/payouts')->assertOk()->assertJsonPath('data.0.iban', self::IBAN)
            ->assertJsonPath('data.0.holder', 'Nima')->assertJsonPath('data.0.items.0.share', 105000);
        $this->postJson(self::PANEL."/payouts/$second/paid", ['date' => '2026-12-29', 'tracking' => 'x'])->assertStatus(409);
        $this->postJson(self::PANEL."/payouts/$second/start")->assertOk();
        $this->postJson(self::PANEL."/payouts/$second/start")->assertStatus(409);
        $this->as($designer)->deleteJson(self::EARNINGS."/payouts/$second")->assertStatus(409)->assertJsonPath('code', 'not_cancellable');
        $this->as($admin)->postJson(self::PANEL."/payouts/$second/reject", [])->assertStatus(422);
        $this->postJson(self::PANEL."/payouts/$second/reject", ['reason' => 'شبا مسدود است'])->assertOk();
        $this->assertMoney($designer, ['available' => 105000, 'settling' => 0]);
        $this->as($designer)->getJson(self::EARNINGS)->assertOk()->assertJsonPath('payouts.0.status', 'rejected')
            ->assertJsonPath('payouts.0.reason', 'شبا مسدود است');

        $third = $this->postJson(self::EARNINGS.'/payouts', ['amount' => 105000])->assertCreated()->json('id');
        $this->as($admin)->postJson(self::PANEL."/payouts/$third/start")->assertOk();
        $this->postJson(self::PANEL."/payouts/$third/paid", ['date' => '2026-12-29', 'tracking' => '998877'])->assertOk();
        $this->postJson(self::PANEL."/payouts/$third/reject", ['reason' => 'x'])->assertStatus(409);
        $this->as($designer)->getJson(self::EARNINGS)->assertOk()->assertJsonPath('balances.paid', 105000)
            ->assertJsonPath('balances.available', 0)->assertJsonPath('payouts.0.tracking', '998877')
            ->assertJsonPath('rows.data.0.status', 'paid');
        $this->assertSame(1, $designer->notifications()->get()->filter(fn ($n) => str_contains(json_encode($n->data, JSON_UNESCAPED_UNICODE), 'واریز شد'))->count());

        // Nobody else sees or touches it (F-364).
        $other = $this->designer(0, self::OTHER_IBAN);
        $this->as($other)->deleteJson(self::EARNINGS."/payouts/$third")->assertNotFound();
        $this->getJson(self::EARNINGS)->assertOk()->assertJsonCount(0, 'payouts')->assertJsonPath('rows.total', 0);
    }

    public function test_a_returned_sale_withdraws_the_waiting_request_first(): void
    {
        $this->settings(['minimum_payout' => 1000]);
        $designer = $this->designer();
        $order = $this->sale([$designer->id => 10000], 100000);
        $this->release($order);
        $id = $this->as($designer)->postJson(self::EARNINGS.'/payouts', ['amount' => 100000])->assertCreated()->json('id');
        $this->act($order, 'back', 'shipped');

        $this->assertMoney($designer, ['pending' => 100000, 'available' => 0, 'settling' => 0, 'owed' => 0]);
        $this->assertSame('cancelled', DB::table('designer_payouts')->where('id', $id)->value('status'));
    }

    public function test_changing_the_account_needs_a_code_and_the_team_and_closes_the_open_request(): void
    {
        $this->settings(['minimum_payout' => 1000]);
        $designer = $this->designer();
        $this->release($this->sale([$designer->id => 10000], 100000));
        $id = $this->as($designer)->postJson(self::EARNINGS.'/payouts', ['amount' => 100000])->assertCreated()->json('id');
        $bank = ['iban' => self::OTHER_IBAN, 'card' => '۶۰۳۷۹۹۱۱۱۱۱۱۱۱۱۱', 'holder' => 'Nima', 'code' => '123456'];
        $this->postJson(self::EARNINGS.'/bank', $bank)->assertStatus(422)->assertJsonPath('code', 'code_expired');
        $this->postJson(self::EARNINGS.'/bank/code')->assertOk()->assertJsonPath('length', 6);
        $this->postJson(self::EARNINGS.'/bank', ['code' => '000000'] + $bank)->assertStatus(422)->assertJsonPath('code', 'code_invalid');
        $this->postJson(self::EARNINGS.'/bank', ['iban' => 'IR000000000000000000000000'] + $bank)->assertStatus(422)
            ->assertJsonValidationErrors('iban');
        $this->postJson(self::EARNINGS.'/bank', $bank)->assertCreated();

        $this->assertSame('cancelled', DB::table('designer_payouts')->where('id', $id)->value('status'));
        $this->assertMoney($designer, ['available' => 100000, 'settling' => 0]);
        $this->getJson(self::EARNINGS)->assertOk()->assertJsonPath('payout.blocked', 'bank_change')
            ->assertJsonPath('bank.iban', '0001')->assertJsonPath('bank_change.iban', '9002');
        $this->postJson(self::EARNINGS.'/payouts', ['amount' => 100000])->assertStatus(409)->assertJsonPath('code', 'bank_change');

        $blind = $this->admin('panel.settlements.view', 'panel.settlements.approve');
        $change = $this->as($blind)->getJson(self::PANEL.'/bank-changes')->assertOk()->assertJsonPath('data.0.next.iban', 'IR…9002')->json('data.0.id');
        $this->postJson(self::PANEL."/bank-changes/$change/approve")->assertForbidden();
        $this->as($this->admin())->getJson(self::PANEL.'/bank-changes')->assertOk()
            ->assertJsonPath('data.0.previous.iban', self::IBAN)->assertJsonPath('data.0.next.iban', self::OTHER_IBAN);
        $this->postJson(self::PANEL."/bank-changes/$change/approve")->assertOk();
        $this->postJson(self::PANEL."/bank-changes/$change/approve")->assertStatus(409);

        $next = $this->as($designer)->postJson(self::EARNINGS.'/payouts', ['amount' => 100000])->assertCreated()->json('id');
        $stored = json_decode(Crypt::decryptString(DB::table('designer_payouts')->where('id', $next)->value('bank')), true);
        $this->assertSame(self::OTHER_IBAN, $stored['iban']);
        // Nothing of the numbers is stored in the clear.
        $this->assertStringNotContainsString(self::OTHER_IBAN, json_encode(DB::table('designer_bank_changes')->get()));
    }

    public function test_the_review_hold_is_off_until_its_conditions_are_filled_and_the_team_decides(): void
    {
        $designer = $this->designer();
        $plain = $this->sale([$designer->id => 10000], 600000);
        $this->assertNull(DB::table('designer_earnings')->value('flags'));
        $this->settings(['stop_share_percent' => '50', 'stop_bulk_count' => 100, 'stop_multiplier' => '3', 'stop_days' => 10]);
        $held = $this->sale([$designer->id => 10000], 600000);
        $bulk = $this->sale([$designer->id => 10000], 100, 100, 400, 100000000);
        $small = $this->sale([$designer->id => 10000], 100000);
        foreach ([$plain, $held, $bulk, $small] as $order) $this->ship($order);
        $this->travel(15)->days();
        app(Earnings::class)->sweep();
        $this->assertMoney($designer, ['available' => 700000, 'pending' => 640000]);

        $admin = $this->admin();
        $flagged = $this->as($admin)->getJson(self::PANEL.'/holds')->assertOk()->assertJsonCount(2, 'flagged')
            ->assertJsonPath('flagged.0.reasons', ['share'])->assertJsonPath('flagged.1.reasons', ['bulk'])->json('flagged');
        $this->postJson(self::PANEL."/holds/{$flagged[0]['id']}/keep")->assertOk();
        $this->travel(10)->days();
        app(Earnings::class)->sweep();
        // The kept one stays; the other ran out of its days.
        $this->assertMoney($designer, ['available' => 740000, 'pending' => 600000]);
        $this->as($admin)->postJson(self::PANEL."/holds/{$flagged[0]['id']}/release")->assertOk();
        $this->assertMoney($designer, ['available' => 1340000, 'pending' => 0]);
    }

    public function test_a_copyright_report_keeps_the_waiting_income_until_it_is_settled(): void
    {
        $designer = $this->designer();
        $order = $this->sale([$designer->id => 10000], 100000);
        $work = DB::table('studio_works')->insertGetId(['designer_id' => $designer->id, 'name' => 'Art', 'draft' => '{}',
            'income_held_at' => now(), 'income_hold_reason' => 'گزارش نقض حق', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('designer_earnings')->update(['studio_work_id' => $work]);
        $this->release($order);
        $this->assertMoney($designer, ['available' => 0, 'pending' => 100000]);
        $this->as($designer)->getJson(self::EARNINGS)->assertOk()->assertJsonPath('rows.data.0.hold', 'copyright')
            ->assertJsonPath('rows.data.0.hold_reason', 'گزارش نقض حق');
        $this->as($this->admin())->getJson(self::PANEL.'/holds')->assertOk()->assertJsonPath('works.0.pending', 100000);
        $this->postJson(self::PANEL."/works/$work/release-income")->assertOk();
        $this->assertMoney($designer, ['available' => 100000, 'pending' => 0]);
    }

    public function test_the_debt_is_forgiven_and_corrections_are_rows_of_their_own(): void
    {
        $designer = $this->designer(80000);
        $this->as($this->admin('panel.settlements.view'))->postJson(self::PANEL."/designers/$designer->id/waive",
            ['reason' => 'x', 'remaining' => 80000])->assertForbidden();
        $admin = $this->admin();
        $this->as($admin)->getJson(self::PANEL.'/designers')->assertOk()->assertJsonPath('data.0.debt.initial', 80000);
        $this->postJson(self::PANEL."/designers/$designer->id/waive", ['remaining' => 80000])->assertStatus(422);
        $this->postJson(self::PANEL."/designers/$designer->id/waive", ['reason' => 'تشویقی', 'remaining' => 80000])->assertOk();
        $key = (string) Str::uuid();
        foreach ([1, 2] as $twice) {
            $this->postJson(self::PANEL."/designers/$designer->id/adjust", ['amount' => 5000, 'reason' => 'اصلاح', 'key' => $key])->assertOk();
        }
        $this->postJson(self::PANEL."/designers/$designer->id/adjust", ['amount' => -6000, 'reason' => 'x', 'key' => (string) Str::uuid()])
            ->assertStatus(422);
        $this->assertMoney($designer, ['debt' => 0, 'available' => 5000]);
        $this->as($designer)->getJson(self::EARNINGS)->assertOk()->assertJsonPath('debt.initial', 80000)
            ->assertJsonPath('debt.waived', 80000)->assertJsonPath('debt.remaining', 0)->assertJsonCount(2, 'adjustments');
    }

    public function test_a_stopped_designer_keeps_only_the_income_pages_and_a_stop_request_reaches_the_team(): void
    {
        $designer = $this->designer(10000);
        $this->as($designer)->postJson('/api/fa/v1/designer/stop-request', ['note' => 'سفر'])->assertOk();
        $this->postJson('/api/fa/v1/designer/stop-request')->assertOk();
        $this->assertSame(1, DB::table('designer_stop_requests')->count());
        $this->as($this->admin())->getJson(self::PANEL.'/designers')->assertOk()->assertJsonPath('data.0.stop_request.note', 'سفر');

        $boss = $this->panelAccount(['type' => 'admin'], null);
        $boss->givePermissionTo('designers.disable', 'designers.enable');
        $this->as($boss)->postJson("/api/v1/admin/designers/$designer->id/disable")->assertOk();
        $this->assertNull(DB::table('designer_stop_requests')->value('open_designer_id'));
        $designer->refresh();
        $this->as($designer)->getJson(self::EARNINGS)->assertOk()->assertJsonPath('access_stopped', true)
            ->assertJsonPath('debt.remaining', 10000);
        $this->getJson('/api/fa/v1/designer/works')->assertForbidden();
        $this->getJson('/api/fa/v1/designer/terms')->assertForbidden();
        // Coming back keeps the old debt and makes no new one.
        $this->as($boss)->postJson("/api/v1/admin/designers/$designer->id/enable")->assertOk();
        $this->assertSame([10000, 1], [Ledger::balances($designer->id)['debt'], DB::table('seller_registration_debts')->count()]);

        $customer = User::create(['first_name' => 'C', 'last_name' => 'C', 'type' => 'customer', 'is_active' => true,
            'email' => Str::uuid().'@example.test', 'password' => bcrypt('x')]);
        $this->as($customer)->getJson(self::EARNINGS)->assertForbidden();
    }
}
