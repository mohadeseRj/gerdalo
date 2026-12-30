<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\Payment\Gateways;
use Modules\Catalog\Services\Payment\Payments;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

/** Step 21: the order is made once and the result of its payment always lands (F-260 to F-269). */
final class PaymentTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const PAY = '/api/v1/cart/checkout/pay';

    private User $user;

    private int $variant;

    protected function setUp(): void
    {
        parent::setUp();
        // Tuesday 29 December 2026, 12:00 in Tehran.
        $this->travelTo(Carbon::parse('2026-12-29 08:30:00'));
        $this->user = $this->buyer();
        $this->actingAs($this->user, 'api');
    }

    private function buyer(): User
    {
        $user = User::create(['first_name' => 'Buyer', 'last_name' => 'Fixture', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        $user->forceFill(['national_id' => '0012345679', 'birth_date' => '1990-01-01', 'gender' => 'female',
            'phone' => '0912'.random_int(1000000, 9999999)])->save();

        return $user;
    }

    /** @return array{int, int} product and variant */
    private function product(int $price = 100000, int $stock = 10): array
    {
        $category = Category::firstOrCreate(['slug' => 'mugs'], ['name' => 'mugs', 'is_active' => true]);
        $slug = 'p'.Str::random(6);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => $slug, 'slug' => "$slug-model"]);
        $model->forceFill(['price_ready' => true, 'price_revision' => 1])->save();
        DB::table('catalog_price_versions')->insert(['model_id' => $model->id, 'revision' => 1, 'editor' => 'test',
            'created_at' => now(), 'rates' => json_encode([
                'production' => [['from' => 1, 'amount' => $price]], 'design' => [], 'platform' => [['from' => 1, 'amount' => 0]],
                'packaging' => [['from' => 1, 'amount' => 0]], 'rate' => 0, 'factor' => 100, 'include_print' => false, 'additions' => [],
            ])]);
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => $slug,
            'price_toman' => $price, 'stock' => $stock, 'is_active' => true, 'selection_enabled' => true]);
        $product = DB::table('products')->insertGetId(['product_model_id' => $model->id, 'name' => $slug, 'title' => $slug,
            'slug' => $slug, 'description' => 'd', 'status' => 'published', 'is_visible' => true, 'published_at' => now()->subDay()]);
        $this->publishProductFixture($product);
        DB::table('catalog_price_cards')->insert(['product_id' => $product, 'variant_id' => $variant, 'unit' => $price]);

        return [$product, $variant];
    }

    private function method(string $kind = 'post', int $cost = 50000, int $capacity = 1): int
    {
        $courier = $kind === 'courier';

        return DB::table('shipping_methods')->insertGetId([
            'kind' => $kind, 'name_fa' => $courier ? 'پیک' : 'پست', 'name_en' => $courier ? 'Courier' : 'Post',
            'cost' => $cost, 'days_min' => 1, 'days_max' => $courier ? 1 : 3,
            'weekdays' => $courier ? json_encode([1, 2, 3, 4, 5, 6, 7]) : null,
            'slots' => $courier ? json_encode([['key' => '09:00-12:00', 'from' => '09:00', 'to' => '12:00', 'capacity' => $capacity]]) : null,
        ]);
    }

    /** Puts one product in the signed-in buyer's cart and finishes the shipping page. */
    private function ready(int $price = 100000, int $stock = 10, ?array $product = null, ?int $method = null): void
    {
        [$id, $this->variant] = $product ?? $this->product($price, $stock);
        $user = auth('api')->user();
        $this->postJson('/api/v1/cart', ['product_id' => $id, 'variant_id' => $this->variant, 'expected' => $price])->assertOk();
        if (!$user->marketplaceAddresses()->exists()) {
            $user->marketplaceAddresses()->create(['province_id' => 1, 'city_id' => 1, 'is_default' => true,
                'details' => ['address_line' => 'خیابان آزمایشی ۱۲', 'recipient_is_other' => false]]);
        }
        $method ??= DB::table('shipping_methods')->value('id') ?? $this->method();
        $this->postJson('/api/v1/cart/reserve')->assertOk();
        $this->putJson('/api/v1/cart/shipping', ['method_id' => $method])->assertOk();
        if (DB::table('shipping_methods')->where('id', $method)->value('kind') === 'courier') {
            $this->putJson('/api/v1/cart/shipping', ['date' => '2026-12-30', 'slot' => '09:00-12:00'])->assertOk();
        }
    }

    private function review(): array
    {
        return $this->getJson('/api/v1/cart/checkout')->assertOk()->json();
    }

    private function pay(array $data = [])
    {
        return $this->postJson(self::PAY, $data + ['quote' => $this->review()['quote']]);
    }

    /** The tester picks an outcome on the bank page and is sent back to the callback. */
    private function bank(string $url, string $outcome, bool $return = true): ?string
    {
        $token = basename($url);
        $back = $this->post("/api/v1/payments/test-gateway/$token", ['outcome' => $outcome])->assertRedirect()->headers->get('Location');
        if (!$return) return null;

        return $this->get($back)->assertRedirect()->headers->get('Location');
    }

    /** What the scheduler does every minute. */
    private function sweeps(): void
    {
        app(\Modules\Catalog\Services\Cart::class)->sweep();
        app(Payments::class)->sweep();
    }

    private function stock(): int
    {
        return (int) DB::table('catalog_variants')->where('id', $this->variant)->value('stock');
    }

    private function reserved(): int
    {
        return (int) DB::table('catalog_variants')->where('id', $this->variant)->value('reserved_stock');
    }

    private function code(array $values = []): int
    {
        $admin = User::firstOrCreate(['email' => 'codes@example.test'], ['first_name' => 'A', 'last_name' => 'B', 'type' => 'admin',
            'user_type' => 'Admin', 'is_active' => true, 'password' => bcrypt('x')]);

        return DB::table('discount_codes')->insertGetId($values + [
            'code' => 'OFF'.Str::upper(Str::random(5)), 'type' => 'percent', 'value' => 10,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(), 'parts' => '["raw"]', 'actor_id' => $admin->id,
        ]);
    }

    private function apply(int $code): void
    {
        $this->putJson('/api/v1/cart/checkout/code', ['code' => DB::table('discount_codes')->where('id', $code)->value('code')])->assertOk();
    }

    private function admin(string ...$permissions): User
    {
        $admin = User::firstOrCreate(['email' => 'panel@example.test'], ['first_name' => 'P', 'last_name' => 'Q', 'type' => 'admin',
            'user_type' => 'Admin', 'is_active' => true, 'password' => bcrypt('x')]);
        if ($permissions) $admin->givePermissionTo($permissions);

        return $admin;
    }

    public function test_stopped_product_is_refused_before_payment(): void
    {
        $product = $this->product();
        $this->ready(product: $product);
        $quote = $this->review()['quote'];
        DB::table('products')->where('id', $product[0])->update(['status' => 'draft', 'is_visible' => false]);
        $this->postJson(self::PAY, ['quote' => $quote])->assertConflict()->assertJsonPath('refused', 'stopped')
            ->assertJsonFragment([
                'message' => 'فروش یکی از محصولات سبد متوقف شده است. آن را از سبد حذف کنید و دوباره به پرداخت بروید.',
            ]);
        $this->assertDatabaseCount('orders', 0);
        $this->assertDatabaseCount('payment_attempts', 0);
    }

    public function test_one_order_and_one_payment_however_often_the_button_is_pressed(): void
    {
        $this->ready();
        $quote = $this->review()['quote'];
        $first = $this->postJson(self::PAY, ['quote' => $quote])->assertOk()->json();
        $second = $this->postJson(self::PAY, ['quote' => $quote])->assertOk()->json();

        $this->assertSame($first, $second);
        $this->assertDatabaseCount('orders', 1);
        $this->assertDatabaseCount('payment_attempts', 1);
        $order = Order::first();
        $this->assertSame(['pending_payment', 150000], [$order->status, $order->total_toman]);
        $attempt = DB::table('payment_attempts')->first();
        $this->assertSame(150000, (int) $attempt->amount_toman);
        $this->assertSame(['goods' => 100000, 'original' => 100000, 'product_discount' => 0, 'code_discount' => 0,
            'shipping' => 50000, 'payable' => 150000], json_decode($attempt->amounts, true));
        // The address is stored encrypted, as in the address book.
        $this->assertStringNotContainsString('address_line', DB::table('orders')->value('snapshot'));
        // Nothing is sold before the gateway confirms.
        $this->assertSame([10, 1], [$this->stock(), $this->reserved()]);
    }

    public function test_a_successful_payment_is_final_and_a_repeated_answer_changes_nothing(): void
    {
        $this->ready(100000, 3);
        $code = $this->code();
        $this->apply($code);
        $url = $this->pay()->assertOk()->json('url');
        $token = basename($url);
        $order = (int) DB::table('orders')->value('id');

        $this->assertStringEndsWith("/checkout/result/?order=$order", $this->bank($url, 'paid'));
        $this->assertSame([2, 0], [$this->stock(), $this->reserved()]);
        $this->assertDatabaseHas('orders', ['id' => $order, 'status' => 'paid', 'total_toman' => 140000]);
        $this->assertDatabaseCount('cart_lines', 0);
        $this->assertDatabaseCount('cart_reservations', 0);
        $this->assertNotNull(DB::table('discount_code_uses')->value('consumed_at'));
        $line = DB::table('order_lines')->first();
        $this->assertSame(100000, (int) $line->total_toman);
        $this->assertSame(100, json_decode($line->pricing, true)['row']['table']['factor']);
        $this->assertDatabaseHas('notifications', ['notifiable_id' => $this->user->id]);
        $notices = DB::table('notifications')->count();

        $this->get("/api/v1/payments/callback?token=$token")->assertRedirect();
        $this->get("/api/v1/payments/callback?token=$token")->assertRedirect();
        $this->assertSame([2, $notices], [$this->stock(), DB::table('notifications')->count()]);
        $this->assertDatabaseCount('orders', 1);

        $this->getJson("/api/v1/cart/orders/$order")->assertOk()->assertJsonPath('result', 'paid')
            ->assertJsonPath('total', 140000)->assertJsonPath('address.line', 'خیابان آزمایشی ۱۲')
            ->assertJsonPath('delivery.name', 'پست');
        $this->assertNotNull($this->getJson("/api/v1/cart/orders/$order")->json('tracking'));
        $this->actingAs($this->buyer(), 'api')->getJson("/api/v1/cart/orders/$order")->assertNotFound();
    }

    public function test_a_failed_payment_retries_the_same_order_and_back_to_cart_gives_it_up(): void
    {
        $this->ready();
        $id = $this->code(['max_uses' => 1]);
        $this->apply($id);
        $url = $this->pay()->json('url');
        $order = (int) DB::table('orders')->value('id');
        $this->bank($url, 'cancelled');

        $result = $this->getJson("/api/v1/cart/orders/$order")->assertJsonPath('result', 'failed')
            ->assertJsonPath('status', 'pending_payment')->json();
        $this->assertSame(1, $this->reserved());
        // The place the unpaid order holds is the buyer's own: the code still fits.
        $review = $this->review();
        $this->assertNull($review['code']['problem']);
        $this->assertSame($result['quote'], $review['quote']);
        $again = $this->postJson(self::PAY, ['quote' => $result['quote']])->assertOk()->json();
        $this->assertSame($order, $again['order']);
        $this->assertNotSame($url, $again['url']);
        $this->assertDatabaseCount('orders', 1);
        $this->assertDatabaseCount('payment_attempts', 2);

        // While the bank page is open the order cannot be given up.
        $this->postJson("/api/v1/cart/orders/$order/cancel")->assertStatus(409)->assertJsonPath('code', 'payment_checking');
        $this->bank($again['url'], 'failed');
        $this->postJson("/api/v1/cart/orders/$order/cancel")->assertOk()->assertJsonPath('status', 'cancelled')
            ->assertJsonPath('result', 'cancelled');
        $this->assertDatabaseHas('discount_codes', ['id' => $id, 'taken_count' => 0]);
        $this->assertDatabaseCount('cart_lines', 1);
    }

    public function test_any_change_is_confirmed_again_before_the_gateway(): void
    {
        $this->ready();
        $quote = $this->review()['quote'];
        DB::table('shipping_methods')->update(['cost' => 70000]);
        $this->postJson(self::PAY, ['quote' => $quote])->assertStatus(409)->assertJsonPath('refused', 'changed')
            ->assertJsonPath('checkout.payable', 170000);
        $this->assertDatabaseCount('orders', 0);

        // A code that stopped fitting is shown with its reason and then left out.
        $id = $this->code();
        $this->apply($id);
        $quote = $this->review()['quote'];
        DB::table('discount_codes')->where('id', $id)->update(['is_active' => false]);
        $state = $this->postJson(self::PAY, ['quote' => $quote])->assertStatus(409)->json('checkout');
        $this->assertSame('code_invalid', $state['code']['problem']);
        $this->postJson(self::PAY, ['quote' => $state['quote']])->assertOk();
        $this->assertDatabaseHas('orders', ['total_toman' => 170000]);
        $this->assertDatabaseCount('discount_code_uses', 0);
    }

    public function test_the_last_code_place_and_courier_time_go_to_one_buyer(): void
    {
        $courier = $this->method('courier');
        $code = $this->code(['max_uses' => 1]);
        $this->ready(method: $courier);
        $this->apply($code);
        $other = $this->buyer();
        $this->actingAs($other, 'api');
        $this->ready(method: $courier);
        $this->apply($code);
        $late = $this->review()['quote'];

        $this->actingAs($this->user, 'api');
        $this->pay()->assertOk();
        $this->assertDatabaseCount('shipping_slot_bookings', 1);

        $this->actingAs($other, 'api');
        $state = $this->postJson(self::PAY, ['quote' => $late])->assertStatus(409)->json('checkout');
        $this->assertSame(['slot', 'code_capacity'], [$state['shipping']['notice'], $state['code']['problem']]);
        $this->postJson(self::PAY, ['quote' => $state['quote']])->assertStatus(409)->assertJsonPath('code', 'slot');
        $this->assertDatabaseCount('orders', 1);
    }

    public function test_an_unpaid_order_ends_with_its_reservation_and_frees_what_it_held(): void
    {
        $courier = $this->method('courier');
        $this->ready(method: $courier);
        $code = $this->code(['max_uses' => 1]);
        $this->apply($code);
        $url = $this->pay()->json('url');
        $order = (int) DB::table('orders')->value('id');
        // The buyer closes the browser on the bank page; the session ends and the order with it.
        $this->travel(31)->minutes();
        $this->sweeps();

        $this->assertDatabaseHas('orders', ['id' => $order, 'status' => 'cancelled']);
        $this->assertDatabaseCount('shipping_slot_bookings', 0);
        $this->assertDatabaseCount('discount_code_uses', 0);
        $this->assertSame([10, 0], [$this->stock(), $this->reserved()]);
        $this->getJson("/api/v1/cart/orders/$order")->assertJsonPath('result', 'expired');
        $this->assertNotNull($url);
    }

    public function test_an_unknown_result_waits_and_a_late_confirmation_needs_stock(): void
    {
        $product = $this->product(100000, 1);
        $this->ready(product: $product);
        $url = $this->pay()->json('url');
        $token = basename($url);
        $order = (int) DB::table('orders')->value('id');
        $this->bank($url, 'unknown');

        $this->getJson("/api/v1/cart/orders/$order")->assertJsonPath('result', 'unknown')->assertJsonPath('status', 'checking_payment');
        $this->pay()->assertStatus(409)->assertJsonPath('code', 'payment_checking');
        $this->postJson("/api/v1/cart/orders/$order/cancel")->assertStatus(409);
        $this->travel(31)->minutes();
        $this->sweeps();
        $this->assertDatabaseHas('orders', ['id' => $order, 'status' => 'checking_payment']);
        $this->assertSame([1, 0], [$this->stock(), $this->reserved()]);

        // Someone else buys the released piece first.
        $this->actingAs($this->buyer(), 'api');
        $this->ready(product: $product);
        $this->bank($this->pay()->assertOk()->json('url'), 'paid');
        $this->assertSame(0, $this->stock());

        DB::table('payment_attempts')->where('token', $token)->update(['updated_at' => now()->subHour()]);
        Cache::put("test-gateway:$token",
            ['outcome' => 'paid', 'amount' => 1500000, 'return' => '', 'started' => 1], 600);
        app(Payments::class)->sweep();
        $this->assertDatabaseHas('orders', ['id' => $order, 'status' => 'refund_due', 'problem' => 'stock']);
        $this->assertSame(0, $this->stock());
        $this->actingAs($this->user, 'api')->getJson("/api/v1/cart/orders/$order")->assertJsonPath('result', 'refund');
    }

    public function test_a_late_confirmation_with_stock_places_the_order(): void
    {
        $this->ready(100000, 2);
        $url = $this->pay()->json('url');
        $this->bank($url, 'unknown');
        $this->travel(31)->minutes();
        $this->bank($url, 'paid');

        $this->assertDatabaseHas('orders', ['status' => 'paid']);
        $this->assertSame([1, 0], [$this->stock(), $this->reserved()]);
    }

    public function test_a_late_confirmation_keeps_its_code_and_order_when_their_places_are_taken(): void
    {
        $admin = $this->admin('panel.orders.view', 'panel.payments.view');
        $courier = $this->method('courier');
        $code = $this->code(['max_uses' => 1]);
        $this->ready(method: $courier);
        $this->apply($code);
        $sold = $this->variant;
        $url = $this->pay()->json('url');
        $order = (int) DB::table('orders')->value('id');
        $this->bank($url, 'failed');
        $this->travel(31)->minutes();
        $this->sweeps();
        $this->assertDatabaseHas('orders', ['id' => $order, 'status' => 'cancelled']);

        // Another buyer takes the last code place and the last courier place.
        $this->actingAs($this->buyer(), 'api');
        $this->ready(method: $courier);
        $this->apply($code);
        $this->pay()->assertOk();

        Cache::put('test-gateway:'.basename($url),
            ['outcome' => 'paid', 'amount' => 1400000, 'return' => '', 'started' => 1], 600);
        $this->get('/api/v1/payments/callback?token='.basename($url))->assertRedirect();

        $this->assertDatabaseHas('orders', ['id' => $order, 'status' => 'paid', 'total_toman' => 140000, 'problem' => 'slot']);
        $this->assertDatabaseHas('discount_code_uses', ['order_id' => $order, 'code_id' => $code, 'amount_toman' => 10000]);
        $this->assertNotNull(DB::table('discount_code_uses')->where('order_id', $order)->value('consumed_at'));
        $this->assertDatabaseHas('discount_codes', ['id' => $code, 'taken_count' => 2, 'taken_amount' => 20000]);
        // The full time is not booked past its capacity.
        $this->assertDatabaseMissing('shipping_slot_bookings', ['order_id' => $order]);
        $this->assertSame(9, (int) DB::table('catalog_variants')->where('id', $sold)->value('stock'));
        // The buyer is not shown the time that could not be kept.
        $this->actingAs($this->user, 'api')->getJson("/api/v1/cart/orders/$order")->assertJsonPath('delivery.reschedule', true);
        $notices = $admin->notifications()->get()->pluck('data');
        $this->assertStringContainsString("سفارش ".str_replace(range(0, 9), preg_split("//u", "۰۱۲۳۴۵۶۷۸۹", -1, PREG_SPLIT_NO_EMPTY), (string) $order), $notices->firstWhere('kind', 'admin_slot_full')['body']['fa']);
        $this->assertNull($notices->firstWhere('kind', 'admin_late_payment'));
    }

    public function test_a_wrong_amount_waits_for_finance_and_only_a_matching_inquiry_approves_it(): void
    {
        $this->ready();
        $url = $this->pay()->json('url');
        $order = (int) DB::table('orders')->value('id');
        $attempt = (int) DB::table('payment_attempts')->value('id');
        $this->bank($url, 'mismatch');
        $this->assertDatabaseHas('orders', ['id' => $order, 'status' => 'finance_review']);
        $this->assertDatabaseHas('payment_attempts', ['status' => 'mismatch', 'reported_amount' => 1490000, 'reported_unit' => 'IRR']);
        $this->assertSame(10, $this->stock());

        $this->actingAs($this->admin(), 'api')->getJson('/api/v1/admin/payments')->assertForbidden();
        $this->actingAs($this->admin('panel.payments.view'), 'api')->getJson('/api/v1/admin/payments?filter=finance')
            ->assertOk()->assertJsonPath('data.0.order', $order);
        $this->postJson("/api/v1/admin/payments/$attempt/inquire")->assertForbidden();
        $admin = $this->admin('panel.payments.update');
        $this->actingAs($admin, 'api')->postJson("/api/v1/admin/payments/$attempt/inquire")
            ->assertOk()->assertJsonPath('order_status', 'finance_review');

        $token = basename($url);
        Cache::put("test-gateway:$token",
            ['outcome' => 'paid', 'amount' => 1500000, 'return' => '', 'started' => 1], 600);
        $this->postJson("/api/v1/admin/payments/$attempt/inquire")->assertOk()->assertJsonPath('order_status', 'paid');
        $this->assertSame(9, $this->stock());
        // Refunding is only for an order that still waits for finance.
        $this->postJson("/api/v1/admin/payments/orders/$order/refund")->assertForbidden();
        $this->actingAs($this->admin('panel.payments.approve'), 'api')->postJson("/api/v1/admin/payments/orders/$order/refund")
            ->assertOk()->assertJsonPath('order_status', 'paid');
    }

    public function test_finance_can_send_a_mismatch_to_refund(): void
    {
        $courier = $this->method('courier');
        $this->ready(method: $courier);
        $this->bank($this->pay()->json('url'), 'mismatch');
        $order = (int) DB::table('orders')->value('id');

        $this->actingAs($this->admin('panel.payments.approve'), 'api')->postJson("/api/v1/admin/payments/orders/$order/refund")
            ->assertOk()->assertJsonPath('order_status', 'refund_due');
        $this->assertDatabaseCount('shipping_slot_bookings', 0);
        $this->assertDatabaseHas('logs', ['action' => 'payment.refund_due']);
    }

    public function test_a_second_successful_payment_of_one_order_is_marked_for_return(): void
    {
        $this->ready();
        $first = $this->pay()->json('url');
        $this->bank($first, 'failed');
        $order = (int) DB::table('orders')->value('id');
        $second = $this->pay()->json('url');
        $this->bank($second, 'paid');
        // The bank later says the first try was paid as well.
        Cache::put('test-gateway:'.basename($first),
            ['outcome' => 'paid', 'amount' => 1500000, 'return' => '', 'started' => 1], 600);
        $this->get('/api/v1/payments/callback?token='.basename($first))->assertRedirect();

        $this->assertDatabaseHas('orders', ['id' => $order, 'status' => 'paid']);
        $this->assertSame(1, DB::table('payment_attempts')->where('duplicate', true)->count());
        $this->assertSame(9, $this->stock());
    }

    public function test_a_free_order_is_placed_once_without_a_gateway(): void
    {
        $this->method('post', 0);
        $this->ready();
        $this->apply($this->code(['value' => 100]));
        $quote = $this->review()['quote'];
        $first = $this->postJson(self::PAY, ['quote' => $quote])->assertOk()->assertJsonPath('url', null)->json();
        $this->postJson(self::PAY, ['quote' => $quote])->assertOk()->assertExactJson($first);

        $this->assertDatabaseHas('orders', ['id' => $first['order'], 'status' => 'paid', 'total_toman' => 0]);
        $this->assertDatabaseCount('orders', 1);
        $this->assertDatabaseCount('payment_attempts', 0);
        $this->assertSame(9, $this->stock());
    }

    public function test_gateways_are_chosen_ordered_and_watched_from_the_panel(): void
    {
        $this->ready();
        $this->assertSame(['test'], array_column($this->review()['gateways'], 'key'));
        $admin = $this->admin('settings.view', 'settings.update');
        $url = '/api/v1/admin/payments/gateways';
        $this->getJson($url)->assertForbidden();
        $this->actingAs($admin, 'api')->getJson($url)->assertOk()->assertJsonPath('gateways.0.key', 'test');
        $this->putJson($url, ['gateways' => [['key' => 'test', 'is_active' => false], ['key' => 'test2', 'is_active' => false]]])
            ->assertStatus(422);
        $this->putJson($url, ['gateways' => [['key' => 'test2', 'is_active' => true], ['key' => 'test', 'is_active' => true]]])->assertOk();

        $this->actingAs($this->user, 'api');
        $this->assertSame(['test2', 'test'], array_column($this->review()['gateways'], 'key'));
        // With two active the buyer has to pick one.
        $this->pay()->assertStatus(422)->assertJsonPath('code', 'gateway');
        $this->assertDatabaseCount('orders', 0);
        $this->pay(['gateway' => 'test2'])->assertOk();
        $this->assertDatabaseHas('payment_attempts', ['gateway' => 'test2']);

        $gateways = app(Gateways::class);
        foreach (range(1, 3) as $n) $gateways->failed('test', 'timeout');
        $this->actingAs($this->admin('panel.payments.view'), 'api')->getJson('/api/v1/admin/payments')
            ->assertOk()->assertJsonPath('warnings.0.count', 3)->assertJsonPath('warnings.0.error', 'timeout');
    }

    public function test_a_stopped_shop_places_no_new_order(): void
    {
        $this->ready();
        DB::table('marketplace_settings')->update(['sales_stop_message' => 'فروش موقتاً بسته است']);
        $this->pay()->assertStatus(409)->assertJsonPath('code', 'sales_stopped')->assertJsonPath('message', 'فروش موقتاً بسته است');
        $this->assertDatabaseCount('orders', 0);
    }

    public function test_languages_are_switched_ordered_and_given_a_default_from_the_panel(): void
    {
        $url = '/api/v1/admin/language-settings';
        $this->actingAs($this->admin(), 'api')->getJson($url)->assertForbidden();
        $viewer = $this->admin('settings.view');
        $body = ['languages' => [['code' => 'en', 'is_active' => true], ['code' => 'fa', 'is_active' => false]], 'default' => 'en'];
        $this->actingAs($viewer, 'api')->getJson($url)->assertOk()->assertJsonPath('default', 'fa')->assertJsonPath('editable', false);
        $this->actingAs($viewer, 'api')->putJson($url, $body)->assertForbidden();

        $editor = $this->admin('settings.update');
        $this->actingAs($editor, 'api')->putJson($url, ['default' => 'fa'] + $body)->assertStatus(422)->assertJsonValidationErrors('default');
        $this->actingAs($editor, 'api')->putJson($url, $body)->assertOk()->assertJsonPath('default', 'en')
            ->assertJsonPath('languages.0.code', 'en')->assertJsonPath('languages.1.is_active', false);
        $this->getJson('/api/v1/languages')->assertOk()->assertJsonCount(1)->assertJsonPath('0.code', 'en');
    }

    public function test_a_real_server_has_no_test_gateway(): void
    {
        $this->ready();
        $this->app['env'] = 'production';
        $this->app->forgetInstance(Gateways::class);
        $this->assertSame([], app(Gateways::class)->all());
        $this->assertSame([], $this->review()['gateways']);
        $this->pay()->assertStatus(422)->assertJsonPath('code', 'gateway');
        $this->get('/api/v1/payments/test-gateway/abc')->assertNotFound();
        $this->post('/api/v1/payments/test-gateway/abc', ['outcome' => 'paid'])->assertNotFound();
        $this->assertDatabaseCount('orders', 0);
    }
}
