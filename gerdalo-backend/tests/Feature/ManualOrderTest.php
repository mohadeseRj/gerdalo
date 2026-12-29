<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Auth\Support\PanelPermissions;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\Payment\Payments;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

/** Step 24: orders written by the team, their payment link and the stop of sales (F-229, F-379, F-380, F-426). */
final class ManualOrderTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const MANUAL = '/api/v1/admin/orders/manual';

    private const STOP = '/api/v1/admin/sales-stop';

    private User $staff;

    private int $product;

    private int $variant;

    private int $method;

    protected function setUp(): void
    {
        parent::setUp();
        // Tuesday 29 December 2026, 12:00 in Tehran.
        $this->travelTo(Carbon::parse('2026-12-29 08:30:00'));
        PanelPermissions::install();
        $this->staff = $this->admin('panel.orders.view', 'panel.orders.create');
        [$this->product, $this->variant] = $this->ready(100000, 5);
        $this->method = DB::table('shipping_methods')->insertGetId([
            'kind' => 'post', 'name_fa' => 'پست', 'name_en' => 'Post', 'cost' => 50000, 'days_min' => 1, 'days_max' => 3,
        ]);
    }

    private function admin(string ...$permissions): User
    {
        $admin = User::create(['first_name' => 'Sara', 'last_name' => 'Staff', 'type' => 'admin', 'user_type' => 'Admin',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('x')]);
        $admin->givePermissionTo($permissions);

        return $admin;
    }

    private function manager(): User
    {
        $manager = $this->admin();
        $manager->assignRole('super-admin');

        return $manager;
    }

    private function customer(string $phone = '09120000001'): User
    {
        $user = User::create(['first_name' => 'Nima', 'last_name' => 'Buyer', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('x')]);
        $user->forceFill(['national_id' => '0012345679', 'birth_date' => '1990-01-01', 'gender' => 'female', 'phone' => $phone])->save();
        $user->marketplaceAddresses()->create(['province_id' => 1, 'city_id' => 1, 'is_default' => true,
            'details' => ['address_line' => 'خیابان آزمایشی ۱۲', 'recipient_is_other' => false]]);

        return $user;
    }

    /** @return array{int, int} */
    private function ready(int $price, int $stock): array
    {
        $category = Category::firstOrCreate(['slug' => 'mugs'], ['name' => 'mugs', 'is_active' => true]);
        $slug = 'p'.Str::lower(Str::random(6));
        $model = ProductModel::create(['category_id' => $category->id, 'name' => $slug, 'slug' => "$slug-model"]);
        $model->forceFill(['price_ready' => true, 'price_revision' => 1])->save();
        DB::table('catalog_price_versions')->insert(['model_id' => $model->id, 'revision' => 1, 'editor' => 'test',
            'created_at' => now(), 'rates' => json_encode([
                'production' => [['from' => 1, 'amount' => $price]], 'design' => [], 'platform' => [['from' => 1, 'amount' => 0]],
                'packaging' => [['from' => 1, 'amount' => 0]], 'rate' => 0, 'factor' => 100, 'include_print' => false, 'additions' => [],
            ])]);
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => $slug,
            'price_toman' => $price, 'stock' => $stock, 'is_active' => true, 'selection_enabled' => true]);
        $product = DB::table('products')->insertGetId(['product_model_id' => $model->id, 'name' => $slug, 'title' => "Mug $slug",
            'slug' => $slug, 'description' => 'd', 'status' => 'published', 'is_visible' => true, 'published_at' => now()->subDay()]);
        $this->publishProductFixture($product);
        DB::table('catalog_price_cards')->insert(['product_id' => $product, 'variant_id' => $variant, 'unit' => $price]);

        return [$product, $variant];
    }

    private function payload(array $data = [], int $quantity = 2): array
    {
        $customer = isset($data['phone']) ? [] : ['customer_id' => $data['customer_id'] ?? $this->customer()->id];
        $address = isset($customer['customer_id'])
            ? ['address_id' => DB::table('marketplace_addresses')->where('user_id', $customer['customer_id'])->value('id')] : [];

        return $data + $customer + $address + [
            'lines' => [['product_id' => $this->product, 'variant_id' => $this->variant, 'quantity' => $quantity]],
            'method_id' => $this->method, 'key' => (string) Str::uuid(), 'expected' => 100000 * $quantity + 50000,
        ];
    }

    private function make(array $data = []): array
    {
        return $this->actingAs($this->staff, 'api')->postJson(self::MANUAL, $data ?: $this->payload())->assertOk()->json();
    }

    private function token(array $made): string
    {
        return basename(rtrim($made['url'], '/'));
    }

    private function stop(string $message = 'فروش تا شنبه بسته است'): void
    {
        $this->actingAs($this->manager(), 'api')->putJson(self::STOP, ['message' => $message])->assertOk();
    }

    /** The payer has no session: the link pages are opened as a guest. */
    private function guest(): static
    {
        auth('api')->forgetUser();
        $this->app['auth']->forgetGuards();

        return $this;
    }

    private function bank(string $url, string $outcome): string
    {
        $token = basename($url);
        $back = $this->post("/api/v1/payments/test-gateway/$token", ['outcome' => $outcome])->assertRedirect()->headers->get('Location');

        return $this->get($back)->assertRedirect()->headers->get('Location');
    }

    private function goods(): array
    {
        $row = DB::table('catalog_variants')->find($this->variant);

        return [(int) $row->stock, (int) $row->reserved_stock];
    }

    public function test_a_manual_order_reserves_its_goods_and_leaves_the_customers_cart_alone(): void
    {
        $customer = $this->customer();
        $this->actingAs($customer, 'api')->postJson('/api/v1/cart', ['product_id' => $this->product,
            'variant_id' => $this->variant, 'expected' => 100000])->assertOk();
        $payload = $this->payload(['customer_id' => $customer->id]);

        $review = $this->actingAs($this->staff, 'api')->postJson(self::MANUAL.'/review', $payload)->assertOk()->json();
        $this->assertSame([250000, null, []], [$review['payable'], $review['problem'], $review['missing']]);
        // A review writes nothing.
        $this->assertSame([5, 0], $this->goods());
        $this->assertDatabaseCount('orders', 0);
        $this->assertDatabaseCount('cart_lines', 1);

        $made = $this->make($payload);
        $this->assertSame($made, $this->make($payload));
        $this->assertDatabaseCount('orders', 1);
        $this->assertDatabaseCount('cart_lines', 1);
        $order = Order::first();
        $this->assertSame([$customer->id, 'pending_payment', 250000, true, true, $this->staff->id],
            [$order->user_id, $order->status, $order->total_toman, $order->manual, $order->stock_held, (int) $order->created_by]);
        $this->assertSame([5, 2], $this->goods());
        $this->assertSame(now()->addMinutes(30)->toIso8601ZuluString(), $made['expires_at']);
        $this->assertStringContainsString("/pay/$order->pay_token/", $made['url']);
        $this->assertDatabaseHas('order_events', ['order_id' => $order->id, 'type' => 'manual', 'actor_name' => 'Sara Staff']);
    }

    public function test_the_shops_own_checks_apply_to_a_manual_order(): void
    {
        $customer = $this->customer();
        $this->actingAs($this->staff, 'api');
        $short = $this->payload(['customer_id' => $customer->id], 6);
        $this->postJson(self::MANUAL.'/review', $short)->assertOk()->assertJsonPath('lines.0.problem', 'stock')->assertJsonPath('problem', 'blocked');
        $this->postJson(self::MANUAL, $short)->assertStatus(409)->assertJsonPath('code', 'blocked');
        $this->postJson(self::MANUAL, ['expected' => 1] + $this->payload(['customer_id' => $customer->id]))
            ->assertStatus(409)->assertJsonPath('code', 'changed');
        DB::table('products')->where('id', $this->product)->update(['is_visible' => false]);
        $this->postJson(self::MANUAL, $this->payload(['customer_id' => $customer->id]))->assertStatus(409)->assertJsonPath('code', 'blocked');
        $this->assertDatabaseCount('orders', 0);
        $this->assertDatabaseCount('cart_lines', 0);
        $this->assertSame([5, 0], $this->goods());
    }

    public function test_a_new_number_gets_a_level_one_account_only_when_the_order_is_complete(): void
    {
        $data = $this->payload(['phone' => '۰۹۱۲۹۹۹۸۸۷۷', 'address' => [
            'province_id' => 1, 'city_id' => 1, 'address_line' => 'خیابان تازه، پلاک ۳', 'postal_code' => '1234567890',
            'plate' => '3', 'recipient_is_other' => false,
        ]]);
        $this->actingAs($this->staff, 'api')->postJson(self::MANUAL, $data)->assertStatus(422)->assertJsonValidationErrors('national_id');
        $this->assertDatabaseMissing('users', ['phone' => '09129998877']);

        $data['identity'] = ['first_name' => 'رها', 'last_name' => 'کریمی', 'national_id' => '۰۰۱۲۳۴۵۶۷۹', 'birth_date' => '1995-05-05',
            'gender' => 'female', 'contact_email' => 'raha@example.test'];
        $bad = $data;
        unset($bad['address']['postal_code']);
        $this->postJson(self::MANUAL, $bad)->assertStatus(422)->assertJsonValidationErrors('postal_code');
        $this->assertDatabaseMissing('users', ['phone' => '09129998877']);

        $made = $this->make($data);
        $user = User::where('phone', '09129998877')->firstOrFail();
        $this->assertSame(['customer', 'رها', '0012345679'], [$user->type, $user->first_name, $user->national_id]);
        $this->assertSame(1, $user->marketplaceAddresses()->count());
        $this->assertSame($user->id, Order::find($made['id'])->user_id);
        $this->assertDatabaseCount('users', 2);
        $this->getJson(self::MANUAL.'/customers?q=0912999')->assertOk()->assertJsonPath('data.0.id', $user->id);
        $this->getJson(self::MANUAL.'/customers?q='.urlencode('رها کریمی'))->assertOk()->assertJsonPath('data.0.id', $user->id);
        $this->getJson(self::MANUAL."/customers/$user->id")->assertOk()->assertJsonMissingPath('national_id')->assertJsonPath('missing', []);
    }

    public function test_the_link_shows_only_goods_amount_and_time_and_pays_without_an_account(): void
    {
        $made = $this->make();
        $token = $this->token($made);
        $this->travel(5)->minutes();

        $page = $this->guest()->getJson("/api/v1/pay/$token")->assertOk()->json();
        $this->assertSame(['state', 'total', 'items', 'shipping', 'expires_at', 'now', 'gateways'], array_keys($page));
        $this->assertSame(['name', 'color', 'size', 'image', 'quantity', 'total'], array_keys($page['items'][0]));
        $this->assertSame(['ready', 250000, $made['expires_at']], [$page['state'], $page['total'], $page['expires_at']]);

        $url = $this->postJson("/api/v1/pay/$token")->assertOk()->json('url');
        // Opened and sent again: the same payment and the same deadline.
        $this->assertSame($url, $this->postJson("/api/v1/pay/$token")->assertOk()->json('url'));
        $this->getJson("/api/v1/pay/$token")->assertJsonPath('state', 'open')->assertJsonPath('expires_at', $made['expires_at']);
        $this->assertDatabaseCount('payment_attempts', 1);

        $this->assertStringContainsString("/pay/$token/", $this->bank($url, 'paid'));
        $this->getJson("/api/v1/pay/$token")->assertJsonPath('state', 'paid')->assertJsonPath('gateways', []);
        $this->assertSame([3, 0], $this->goods());
        $this->assertSame('paid', Order::first()->status);
        $this->assertSame(['url' => null], $this->postJson("/api/v1/pay/$token")->assertOk()->json());
        $this->getJson('/api/v1/pay/'.str_repeat('a', 40))->assertNotFound();
    }

    public function test_a_failed_link_payment_can_be_tried_again_until_the_deadline(): void
    {
        $token = $this->token($this->make());
        $this->guest()->bank($this->postJson("/api/v1/pay/$token")->assertOk()->json('url'), 'failed');
        $this->getJson("/api/v1/pay/$token")->assertJsonPath('state', 'failed');
        $this->assertSame([5, 2], $this->goods());
        // The payer comes back from the bank in the language they pressed pay in.
        $url = $this->postJson("/api/v1/pay/$token?locale=en")->assertOk()->json('url');
        $this->assertStringContainsString("/en/pay/$token/", $this->bank($url, 'paid'));
        $this->assertSame([3, 0], $this->goods());
    }

    public function test_an_ended_link_takes_no_payment_and_its_stock_is_free(): void
    {
        $token = $this->token($this->make());
        $this->travel(31)->minutes();

        $this->guest()->postJson("/api/v1/pay/$token")->assertStatus(410)->assertJsonPath('code', 'expired');
        $this->assertSame([5, 0], $this->goods());
        $this->getJson("/api/v1/pay/$token")->assertJsonPath('state', 'expired');
        $this->assertSame('cancelled', Order::first()->status);
        $this->assertDatabaseCount('payment_attempts', 0);
    }

    public function test_an_ended_link_frees_its_stock_while_the_bank_is_silent_and_a_late_payment_needs_stock(): void
    {
        $token = $this->token($this->make());
        $url = $this->guest()->postJson("/api/v1/pay/$token")->assertOk()->json('url');
        $this->travel(31)->minutes();
        app(Cart::class)->sweep();
        app(Payments::class)->sweep();

        $this->assertSame([5, 0], $this->goods());
        DB::table('catalog_variants')->where('id', $this->variant)->update(['stock' => 1]);
        $this->bank($url, 'paid');
        $this->assertSame('refund_due', Order::first()->status);
        $this->assertSame([1, 0], $this->goods());
    }

    public function test_paying_on_the_site_never_replaces_a_manual_order(): void
    {
        $customer = $this->customer();
        $this->make($this->payload(['customer_id' => $customer->id]));
        $this->actingAs($customer, 'api')->postJson('/api/v1/cart', ['product_id' => $this->product,
            'variant_id' => $this->variant, 'expected' => 100000])->assertOk();
        $this->postJson('/api/v1/cart/reserve')->assertOk();
        $this->putJson('/api/v1/cart/shipping', ['method_id' => $this->method])->assertOk();
        $quote = $this->getJson('/api/v1/cart/checkout')->assertOk()->json('quote');
        $this->postJson('/api/v1/cart/checkout/pay', ['quote' => $quote])->assertOk();

        $this->assertSame(['pending_payment', 'pending_payment'], Order::orderBy('id')->pluck('status')->all());
        $this->assertSame([5, 3], $this->goods());
        // The account's own result page sends the customer to the link.
        $manual = Order::orderBy('id')->first();
        $this->getJson("/api/v1/cart/orders/$manual->id")->assertOk()->assertJsonPath('link', $manual->pay_token);
    }

    public function test_a_stop_refuses_new_orders_and_keeps_earlier_ones_payable(): void
    {
        $customer = $this->customer('09120000002');
        $this->actingAs($customer, 'api')->postJson('/api/v1/cart', ['product_id' => $this->product,
            'variant_id' => $this->variant, 'expected' => 100000])->assertOk();
        $this->postJson('/api/v1/cart/reserve')->assertOk();
        $this->putJson('/api/v1/cart/shipping', ['method_id' => $this->method])->assertOk();
        $quote = $this->getJson('/api/v1/cart/checkout')->assertOk()->json('quote');
        $site = $this->postJson('/api/v1/cart/checkout/pay', ['quote' => $quote])->assertOk()->json();
        $this->bank($site['url'], 'failed');
        $made = $this->make();
        $payload = $this->payload(['customer_id' => Order::find($made['id'])->user_id], 1);

        $this->stop();
        $this->actingAs($this->staff, 'api')->postJson(self::MANUAL, $payload)->assertStatus(409)
            ->assertJsonPath('code', 'sales_stopped')->assertJsonPath('message', 'فروش تا شنبه بسته است');
        $this->getJson(self::MANUAL.'/options')->assertJsonPath('stopped', 'فروش تا شنبه بسته است');
        // The order made before the stop is paid on the site as before.
        $again = $this->actingAs($customer, 'api')->postJson('/api/v1/cart/checkout/pay', ['quote' => $quote])->assertOk()->json();
        $this->assertSame($site['order'], $again['order']);
        $this->bank($again['url'], 'paid');
        $this->assertSame('paid', Order::find($site['order'])->status);
        // A second order of the same customer is new and refused.
        $this->postJson('/api/v1/cart', ['product_id' => $this->product, 'variant_id' => $this->variant, 'expected' => 100000])->assertOk();
        $this->postJson('/api/v1/cart/reserve')->assertOk();
        $this->putJson('/api/v1/cart/shipping', ['method_id' => $this->method])->assertOk();
        $new = $this->getJson('/api/v1/cart/checkout')->assertOk()->json('quote');
        $this->postJson('/api/v1/cart/checkout/pay', ['quote' => $new])->assertStatus(409)->assertJsonPath('code', 'sales_stopped');
        $this->assertDatabaseCount('orders', 2);

        // The link made before the stop, until its own deadline; the stop does not move it.
        $token = $this->token($made);
        $this->guest()->getJson("/api/v1/pay/$token")->assertJsonPath('expires_at', $made['expires_at']);
        $this->bank($this->postJson("/api/v1/pay/$token")->assertOk()->json('url'), 'paid');
        $this->assertSame('paid', Order::find($made['id'])->status);

        $this->actingAs($this->manager(), 'api')->deleteJson(self::STOP)->assertOk()->assertJsonPath('message', null)
            ->assertJsonPath('history.0.action', 'sales.resumed')->assertJsonPath('history.1.action', 'sales.stopped')
            ->assertJsonPath('history.1.actor', 'Sara Staff');
        $this->make($payload);
        $this->assertDatabaseCount('orders', 3);
    }

    public function test_only_the_right_people_write_orders_and_stop_sales(): void
    {
        $this->actingAs($this->admin('panel.orders.view', 'panel.orders.update'), 'api');
        $this->getJson(self::MANUAL.'/options')->assertForbidden();
        $this->postJson(self::MANUAL, $this->payload())->assertForbidden();
        $this->actingAs($this->admin('panel.settings.view', 'panel.settings.update', 'settings.update'), 'api');
        $this->getJson(self::STOP)->assertForbidden();
        $this->putJson(self::STOP, ['message' => 'x'])->assertForbidden();
        $this->actingAs($this->customer('09120000003'), 'api')->getJson(self::MANUAL.'/options')->assertForbidden();
        $this->actingAs($this->manager(), 'api')->putJson(self::STOP, ['message' => '  '])->assertStatus(422);
    }

    public function test_a_saved_design_of_the_customer_is_ordered_by_the_team(): void
    {
        Storage::fake('local');
        $category = Category::create(['name' => 'Shirt', 'slug' => 'shirt', 'is_active' => true]);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => 'Shirt', 'slug' => 'tee']);
        $model->forceFill(['raw_status' => 'published', 'raw_version' => 1, 'price_ready' => true, 'price_revision' => 1,
            'raw_settings' => ['area_details' => [['fee_toman' => 0]]]])->save();
        DB::table('catalog_price_versions')->insert(['model_id' => $model->id, 'revision' => 1, 'editor' => 'test',
            'created_at' => now(), 'rates' => json_encode(['production' => [['from' => 1, 'amount' => 120000]], 'design' => [],
                'platform' => [['from' => 1, 'amount' => 0]], 'packaging' => [['from' => 1, 'amount' => 0]], 'rate' => 0,
                'factor' => 100, 'include_print' => false, 'additions' => []])]);
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => 'black',
            'price_toman' => 120000, 'stock' => 3, 'selection_enabled' => true]);
        DB::table('catalog_model_print_areas')->insert(['product_model_id' => $model->id, 'position' => 0,
            'name' => 'Front', 'width_mm' => 100, 'height_mm' => 100, 'pixel_width' => 600, 'pixel_height' => 600, 'safe_margin_mm' => 0]);
        $customer = $this->customer('09120000004');
        $this->actingAs($customer, 'api');
        $draft = $this->postJson('/api/v1/editor-projects', ['name' => 'طرح من'])->assertOk()->json('id');
        // The fake file lives only as long as the object.
        $picture = UploadedFile::fake()->image('p.png', 600, 600);
        $bytes = file_get_contents($picture->getRealPath());
        $hash = hash('sha256', $bytes);
        $this->call('PUT', "/api/v1/editor-projects/$draft/assets/$hash", [], [], [], ['CONTENT_TYPE' => 'application/octet-stream'], $bytes)->assertNoContent();
        $snapshot = ['current' => 0, 'area' => 0, 'files' => [], 'items' => [['slug' => 'tee', 'variant' => $variant, 'pages' => [[
            ['id' => (string) Str::uuid(), 'asset' => $hash, 'name' => 'photo', 'kind' => 'image', 'x' => .5, 'y' => .5, 'width' => .5, 'height' => .5, 'angle' => 0],
        ]]]]];
        $this->putJson("/api/v1/editor-projects/$draft", ['revision' => 0, 'snapshot' => $snapshot])->assertOk();
        $this->postJson("/api/v1/editor-projects/$draft/print", ['revision' => 1, 'item' => 0])->assertOk();
        $snapshot['items'][0]['approved'] = true;
        $this->putJson("/api/v1/editor-projects/$draft", ['revision' => 1, 'snapshot' => $snapshot])->assertOk();
        $kept = $this->postJson('/api/v1/cart/designs', ['project' => $draft, 'revision' => 2, 'consent' => true,
            'items' => [['index' => 0, 'expected' => 120000]]])->assertOk()->json('lines.0.project_id');

        $this->actingAs($this->staff, 'api')->getJson(self::MANUAL."/customers/$customer->id")->assertJsonPath('designs.0.id', $kept);
        $data = $this->payload(['customer_id' => $customer->id, 'lines' => [['project_id' => $kept, 'quantity' => 1]], 'expected' => 170000]);
        $made = $this->make($data);
        $this->assertDatabaseHas('order_lines', ['order_id' => $made['id'], 'project_id' => $kept]);
        // A design of somebody else is not accepted.
        $other = $this->customer('09120000005');
        $own = $other->marketplaceAddresses()->value('id');
        $this->postJson(self::MANUAL, ['customer_id' => $other->id, 'address_id' => $own, 'key' => (string) Str::uuid()] + $data)
            ->assertStatus(409)->assertJsonPath('code', 'blocked');
    }
}
