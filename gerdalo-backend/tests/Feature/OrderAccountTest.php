<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\EditorProjects;
use Modules\Catalog\Services\Orders\OrderWorkflow;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

/** Step 23: the buyer follows, fixes, cancels and repeats an order, and money goes back (F-303 to F-314, F-389 to F-391). */
final class OrderAccountTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const ORDERS = '/api/fa/v1/account/orders';

    private const ADMIN = '/api/v1/admin/orders';

    private User $buyer;

    private User $admin;

    private int $method;

    protected function setUp(): void
    {
        parent::setUp();
        // Tuesday 29 December 2026, 12:00 in Tehran.
        $this->travelTo(Carbon::parse('2026-12-29 08:30:00'));
        Storage::fake('catalog_print_files');
        $this->buyer = $this->buyer();
        $this->admin = User::create(['first_name' => 'Panel', 'last_name' => 'Worker', 'type' => 'admin', 'user_type' => 'Admin',
            'is_active' => true, 'email' => 'team@example.test', 'password' => bcrypt('x')]);
        $this->admin->givePermissionTo(['panel.orders.view', 'panel.orders.update', 'panel.orders.approve', 'panel.payments.approve']);
        $this->method = DB::table('shipping_methods')->insertGetId(['kind' => 'post', 'name_fa' => 'پست', 'name_en' => 'Post',
            'cost' => 50000, 'days_min' => 1, 'days_max' => 3]);
        $this->actingAs($this->buyer, 'api');
    }

    public function test_the_english_address_answers_in_english(): void
    {
        $this->order();
        $order = (int) DB::table('orders')->max('id');
        $line = DB::table('order_lines')->where('order_id', $order)->first();
        $label = json_decode($line->label, true);
        $label['fa']['name'] = 'ماگ';
        $label['en']['name'] = 'Mug';
        DB::table('order_lines')->where('id', $line->id)->update(['label' => json_encode($label)]);
        $english = '/api/en/v1/account';

        $this->assertSame('Mug', $this->getJson("$english/orders")->assertOk()->json('data.0.images.0.name'));
        $page = $this->getJson("$english/orders/$order")->assertOk();
        $this->assertSame('Post', $page->json('delivery.name'));
        $this->assertSame('Mug', $page->json('lines.0.name'));
        $gateway = $this->getJson("$english/payments")->assertOk()->json('data.0.gateway');
        $this->assertDoesNotMatchRegularExpression('/\p{Arabic}/u', $gateway);
        $this->assertDoesNotMatchRegularExpression('/\p{Arabic}/u', $page->json('payments.0.gateway'));
        // Persian stays as it was.
        $this->assertSame('ماگ', $this->getJson(self::ORDERS."/$order")->assertOk()->json('lines.0.name'));

        DB::table('orders')->where('id', $order)->update(['status' => 'delivered']);
        DB::table('catalog_variants')->where('id', $line->variant_id)->update(['stock' => 0]);
        $this->assertSame('Mug', $this->postJson("$english/orders/$order/reorder")->assertOk()->json('unavailable.0.name'));
    }

    private const WAITING = '/api/fa/v1/account/waiting';

    /** F-298: every row, and only while the buyer can act on it. */
    public function test_waiting_lists_only_what_the_buyer_can_act_on(): void
    {
        $this->buyer->forceFill(['contact_email' => 'buyer@example.test'])->save();
        $this->getJson(self::WAITING)->assertOk()->assertExactJson(['data' => []]);
        $this->buyer->forceFill(['gender' => null])->save();
        $this->getJson(self::WAITING)->assertOk()->assertExactJson(['data' => [['kind' => 'profile', 'fields' => ['gender']]]]);
        $this->buyer->forceFill(['gender' => 'female', 'designer_status' => 'needs_correction'])->save();
        $this->getJson(self::WAITING)->assertOk()->assertExactJson(['data' => [['kind' => 'seller']]]);
        $this->buyer->forceFill(['designer_status' => null])->save();

        // A payment that failed while the goods are held.
        $failed = $this->order(outcome: 'failed');
        $this->getJson(self::WAITING)->assertOk()->assertExactJson(['data' => [['kind' => 'payment', 'order' => $failed]]]);
        // An unknown result is never offered for paying again.
        DB::table('payment_attempts')->where('order_id', $failed)->update(['status' => 'unknown']);
        $this->getJson(self::WAITING)->assertOk()->assertJsonCount(0, 'data');
        DB::table('payment_attempts')->where('order_id', $failed)->update(['status' => 'failed']);
        $this->travel(2)->hours();
        $this->getJson(self::WAITING)->assertOk()->assertJsonCount(0, 'data');
    }

    /** F-298 and F-299: the design sent back for changes, and where the money of each order stands. */
    public function test_a_revision_waits_and_recent_orders_say_whether_they_are_paid(): void
    {
        $this->buyer->forceFill(['contact_email' => 'buyer@example.test'])->save();
        ['order' => $order, 'project' => $project] = $this->designOrder();
        $this->getJson(self::ORDERS)->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.payment', 'paid');
        $this->askForRevision($order);
        $this->getJson(self::WAITING)->assertOk()
            ->assertExactJson(['data' => [['kind' => 'revision', 'order' => $order, 'project' => $project]]]);

        $this->postJson('/api/v1/cart', $this->product())->assertOk();
        $unpaid = $this->checkout('failed');
        $this->getJson(self::ORDERS)->assertOk()->assertJsonPath('data.0.id', $unpaid)->assertJsonPath('data.0.payment', 'unpaid');

        // Somebody else sees none of it.
        $this->actingAs($this->buyer(), 'api');
        $this->getJson(self::WAITING)->assertOk()->assertJsonMissing(['order' => $order]);
    }

    private function buyer(): User
    {
        $user = User::create(['first_name' => 'Buyer', 'last_name' => 'Fixture', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        $user->forceFill(['national_id' => '0012345679', 'birth_date' => '1990-01-01', 'gender' => 'female',
            'phone' => '0912'.random_int(1000000, 9999999)])->save();
        $user->marketplaceAddresses()->create(['province_id' => 1, 'city_id' => 1, 'is_default' => true,
            'details' => ['address_line' => 'خیابان آزمایشی ۱۲', 'recipient_is_other' => false]]);

        return $user;
    }

    private function rates(ProductModel $model, int $price, int $revision = 1): void
    {
        $model->forceFill(['price_ready' => true, 'price_revision' => $revision])->save();
        DB::table('catalog_price_versions')->insert(['model_id' => $model->id, 'revision' => $revision, 'editor' => 'test',
            'created_at' => now(), 'rates' => json_encode(['production' => [['from' => 1, 'amount' => $price]], 'design' => [],
                'platform' => [['from' => 1, 'amount' => 0]], 'packaging' => [['from' => 1, 'amount' => 0]], 'rate' => 0,
                'factor' => 100, 'include_print' => false, 'additions' => []])]);
    }

    /** @return array{product_id: int, variant_id: int, expected: int} */
    private function product(int $price = 100000, int $stock = 10): array
    {
        $category = Category::firstOrCreate(['slug' => 'mugs'], ['name' => 'mugs', 'is_active' => true]);
        $slug = 'p'.Str::random(6);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => $slug, 'slug' => "$slug-model"]);
        $this->rates($model, $price);
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => $slug,
            'price_toman' => $price, 'stock' => $stock, 'is_active' => true, 'selection_enabled' => true]);
        $product = DB::table('products')->insertGetId(['product_model_id' => $model->id, 'name' => $slug, 'title' => $slug,
            'slug' => $slug, 'description' => 'd', 'status' => 'published', 'is_visible' => true, 'published_at' => now()->subDay()]);
        $this->publishProductFixture($product);
        DB::table('catalog_price_cards')->insert(['product_id' => $product, 'variant_id' => $variant, 'unit' => $price]);

        return ['product_id' => $product, 'variant_id' => $variant, 'expected' => $price];
    }

    /** Ships and pays whatever is in the cart through the test gateway. */
    private function checkout(string $outcome = 'paid'): int
    {
        $this->postJson('/api/v1/cart/reserve')->assertOk();
        $this->putJson('/api/v1/cart/shipping', ['method_id' => $this->method])->assertOk();
        $quote = $this->getJson('/api/v1/cart/checkout')->assertOk()->json('quote');
        $paid = $this->postJson('/api/v1/cart/checkout/pay', ['quote' => $quote])->assertOk();
        if ($outcome !== 'open') {
            $back = $this->post('/api/v1/payments/test-gateway/'.basename($paid->json('url')), ['outcome' => $outcome])
                ->assertRedirect()->headers->get('Location');
            $this->get($back)->assertRedirect();
        }
        $this->actingAs($this->buyer, 'api');

        return $paid->json('order');
    }

    /** A paid order of one ready product: 100,000 of goods and 50,000 of post. */
    private function order(?array $product = null, string $outcome = 'paid'): int
    {
        $this->postJson('/api/v1/cart', $product ?? $this->product())->assertOk();

        return $this->checkout($outcome);
    }

    /** @return array{order: int, project: string, variant: int} a paid order of the buyer's own design */
    private function designOrder(): array
    {
        $category = Category::create(['name' => 'Shirt', 'slug' => 'shirt', 'is_active' => true]);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => 'Shirt', 'slug' => 'tee']);
        $model->forceFill(['raw_status' => 'published', 'raw_version' => 1,
            'raw_settings' => ['area_details' => [['fee_toman' => 0], ['fee_toman' => 30000]]]])->save();
        $this->rates($model, 120000);
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => 'black',
            'price_toman' => 120000, 'stock' => 5, 'selection_enabled' => true]);
        foreach (['Front', 'Back'] as $position => $name) {
            DB::table('catalog_model_print_areas')->insert(['product_model_id' => $model->id, 'position' => $position, 'name' => $name,
                'width_mm' => 100, 'height_mm' => 100, 'pixel_width' => 600, 'pixel_height' => 600, 'safe_margin_mm' => 0]);
        }
        $draft = $this->postJson('/api/v1/editor-projects', ['name' => 'طرح'])->assertOk()->json('id');
        $url = "/api/v1/editor-projects/$draft";
        $picture = UploadedFile::fake()->image('p.png', 600, 600);
        $bytes = file_get_contents($picture->getRealPath());
        $hash = hash('sha256', $bytes);
        $this->call('PUT', "$url/assets/$hash", [], [], [], ['CONTENT_TYPE' => 'application/octet-stream'], $bytes)->assertNoContent();
        $layer = ['id' => (string) Str::uuid(), 'asset' => $hash, 'name' => 'photo', 'kind' => 'image',
            'x' => .5, 'y' => .5, 'width' => .5, 'height' => .5, 'angle' => 0];
        $snapshot = ['current' => 0, 'area' => 0, 'files' => [],
            'items' => [['slug' => 'tee', 'variant' => $variant, 'pages' => [[$layer], []]]]];
        $this->putJson($url, ['revision' => 0, 'snapshot' => $snapshot])->assertOk();
        $this->postJson("$url/print", ['revision' => 1, 'item' => 0])->assertOk();
        $snapshot['items'][0]['approved'] = true;
        $this->putJson($url, ['revision' => 1, 'snapshot' => $snapshot])->assertOk();
        $added = $this->postJson('/api/v1/cart/designs', ['project' => $draft, 'revision' => 2, 'consent' => true,
            'items' => [['index' => 0, 'expected' => 120000]]])->assertOk();

        return ['order' => $this->checkout(), 'project' => $added->json('lines.0.project_id'), 'variant' => $variant];
    }

    /** Saves a changed design in the buyer's own project, approved as the editor does it. */
    private function edit(string $project, \Closure $change, bool $approve = true): void
    {
        $url = "/api/v1/editor-projects/$project";
        $saved = $this->getJson($url)->assertOk();
        $snapshot = $saved->json('snapshot');
        unset($snapshot['items'][0]['name'], $snapshot['items'][0]['areas'], $snapshot['items'][0]['version']);
        foreach ($snapshot['items'][0]['pages'] as &$page) {
            foreach ($page as &$layer) unset($layer['pixelWidth'], $layer['pixelHeight']);
        }
        unset($page, $layer);
        $change($snapshot['items'][0]);
        $snapshot['items'][0]['approved'] = false;
        $revision = $this->putJson($url, ['revision' => $saved->json('revision'), 'snapshot' => $snapshot])->assertOk()->json('revision');
        if (!$approve) return;
        $this->postJson("$url/print", ['revision' => $revision, 'item' => 0])->assertOk();
        $snapshot['items'][0]['approved'] = true;
        $this->putJson($url, ['revision' => $revision, 'snapshot' => $snapshot])->assertOk();
    }

    private function act(int $order, string $action, string $from, array $data = []): void
    {
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN."/$order/actions", compact('action', 'from') + $data)->assertOk();
        $this->actingAs($this->buyer, 'api');
    }

    private function askForRevision(int $order): void
    {
        $this->act($order, 'start', 'paid');
        $this->act($order, 'revise', 'processing', ['reason' => 'نوشته بیرون از کادر است']);
    }

    private function cancel(int $order, int $fee = 0)
    {
        return $this->postJson(self::ORDERS."/$order/cancel", ['reason' => 'changed_mind', 'fee' => $fee]);
    }

    private function refund(int $order, int $amount, array $data = [])
    {
        return $this->actingAs($this->admin, 'api')->postJson(self::ADMIN."/$order/refund",
            $data + ['amount' => $amount, 'date' => '2026-12-29', 'reference' => 'TR-9']);
    }

    private function setting(array $values): void
    {
        $row = DB::table('marketplace_settings')->where('id', 1)->first();
        DB::table('marketplace_settings')->where('id', 1)->update(['values' => json_encode($values + json_decode($row->values, true))]);
    }

    private function row(int $order): object
    {
        return DB::table('orders')->where('id', $order)->first();
    }

    private function kinds(User $user): \Illuminate\Support\Collection
    {
        return $user->notifications()->get()->pluck('data.kind');
    }

    private function stock(int $variant): int
    {
        return (int) DB::table('catalog_variants')->where('id', $variant)->value('stock');
    }

    public function test_the_order_page_shows_everything_and_another_buyer_gets_nothing(): void
    {
        ['order' => $order] = $this->designOrder();
        $line = DB::table('order_lines')->where('order_id', $order)->value('id');

        $page = $this->getJson(self::ORDERS."/$order")->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('status', 'paid')->assertJsonPath('total', 170000)->assertJsonPath('steps.0.key', 'paid')
            ->assertJsonPath('amounts.shipping', 50000)->assertJsonPath('address.line', 'خیابان آزمایشی ۱۲')
            ->assertJsonPath('payments.0.result', 'paid')->assertJsonPath('cancel.refund', 170000)->assertJsonPath('can_reorder', false);
        $this->assertNotEmpty($page->json('payments.0.tracking'));
        $this->get(self::ORDERS."/$order/lines/$line/preview/".$page->json('lines.0.previews.0.page'))->assertOk()
            ->assertHeader('Content-Type', 'image/png');
        $this->getJson('/api/fa/v1/account/payments')->assertOk()->assertJsonPath('data.0.order', $order);
        $this->getJson(self::ORDERS)->assertOk()->assertJsonPath('data.0.detail', true)->assertJsonCount(1, 'data.0.images');

        $this->actingAs($this->buyer(), 'api');
        $this->getJson(self::ORDERS."/$order")->assertNotFound();
        $this->get(self::ORDERS."/$order/lines/$line/preview/0")->assertNotFound();
        $this->cancel($order)->assertNotFound();
        $this->postJson(self::ORDERS."/$order/delivery", ['received' => true])->assertNotFound();
        $this->postJson(self::ORDERS."/$order/revision")->assertNotFound();
        $this->postJson(self::ORDERS."/$order/reorder")->assertNotFound();
        $this->getJson('/api/fa/v1/account/payments')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::ORDERS)->assertOk()->assertJsonCount(0, 'data');
        $this->assertSame('paid', $this->row($order)->status);
    }

    public function test_a_cancellation_keeps_the_fee_and_the_refund_is_recorded_once(): void
    {
        $product = $this->product();
        $order = $this->order($product);
        $this->assertSame(9, $this->stock($product['variant_id']));
        $this->setting(['cancellation_type' => 'percent', 'cancellation_amount' => '10']);

        $this->getJson(self::ORDERS."/$order")->assertJsonPath('cancel.paid', 150000)->assertJsonPath('cancel.fee', 15000)
            ->assertJsonPath('cancel.refund', 135000);
        $this->postJson(self::ORDERS."/$order/cancel", ['fee' => 15000])->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->postJson(self::ORDERS."/$order/cancel", ['reason' => 'other', 'fee' => 15000])->assertJsonValidationErrors('note');
        // The fee the buyer saw is the fee that is taken.
        $this->cancel($order)->assertStatus(409)->assertJsonPath('code', 'fee_changed')->assertJsonPath('fee', 15000);
        $this->cancel($order, 15000)->assertOk()->assertJsonPath('status', 'refund_due');
        $this->assertSame(10, $this->stock($product['variant_id']));
        // A later change of the setting changes nothing.
        $this->setting(['cancellation_amount' => '50']);
        $this->getJson(self::ORDERS."/$order")->assertJsonPath('refund.status', 'refund_due')->assertJsonPath('refund.amount', 135000)
            ->assertJsonPath('refund.fee', 15000)->assertJsonPath('cancel', null)->assertJsonPath('can_reorder', true);
        $this->cancel($order, 75000)->assertStatus(409);

        $this->refund($order, 150001)->assertUnprocessable()->assertJsonValidationErrors('amount');
        $this->refund($order, 140000)->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->refund($order, 135000, ['date' => '2027-01-05'])->assertJsonValidationErrors('date');
        $this->refund($order, 150000, ['reason' => 'هزینهٔ لغو بخشیده شد'])->assertOk()->assertJsonPath('status', 'refunded');
        $this->refund($order, 150000, ['reason' => 'دوباره'])->assertStatus(409);
        $this->assertSame(1, DB::table('order_events')->where(['order_id' => $order, 'type' => 'refunded'])->count());
        $this->actingAs($this->buyer, 'api')->getJson(self::ORDERS."/$order")->assertJsonPath('status', 'refunded')
            ->assertJsonPath('refund.amount', 150000)->assertJsonPath('refund.date', '2026-12-29')->assertJsonPath('refund.reference', 'TR-9');
        $this->assertContains('refund', $this->kinds($this->buyer));
    }

    public function test_the_refund_follows_what_was_really_paid(): void
    {
        // The bank took less than the order costs; finance sends it back.
        $order = $this->order(null, 'mismatch');
        $reported = intdiv((int) DB::table('payment_attempts')->where('order_id', $order)->value('reported_amount'), 10);
        $this->assertNotSame(150000, $reported);
        $this->actingAs($this->admin, 'api')->postJson("/api/v1/admin/payments/orders/$order/refund")->assertOk();
        $this->getJson(self::ADMIN."/$order")->assertOk()->assertJsonPath('refund.paid', $reported)
            ->assertJsonPath('refund.amount', $reported);
        $this->refund($order, $reported + 1, ['reason' => 'x'])->assertUnprocessable()->assertJsonValidationErrors('amount');
        $this->refund($order, $reported)->assertOk();
    }

    public function test_a_fee_as_large_as_the_payment_leaves_nothing_to_return(): void
    {
        $order = $this->order();
        $this->setting(['cancellation_type' => 'fixed', 'cancellation_amount' => '999999999']);
        $this->cancel($order, 150000)->assertOk()->assertJsonPath('status', 'cancelled');
        $this->getJson(self::ORDERS."/$order")->assertJsonPath('refund', null);
        $this->refund($order, 1)->assertStatus(409);
    }

    public function test_an_unpaid_order_is_cancelled_without_money_and_an_unknown_result_cannot_be(): void
    {
        $unknown = $this->order(null, 'unknown');
        $this->assertSame('checking_payment', $this->row($unknown)->status);
        $this->getJson(self::ORDERS."/$unknown")->assertJsonPath('cancel', null);
        $this->cancel($unknown)->assertStatus(409);

        $this->actingAs($this->buyer = $this->buyer(), 'api');
        $unpaid = $this->order(null, 'failed');
        $this->getJson(self::ORDERS."/$unpaid")->assertJsonPath('cancel.refund', 0);
        $this->cancel($unpaid)->assertOk()->assertJsonPath('status', 'cancelled');
        $this->getJson(self::ORDERS."/$unpaid")->assertJsonPath('refund', null);
        $this->assertNotNull($this->row($unpaid)->cancel_reason);
    }

    public function test_an_order_with_a_pack_has_no_cancel_button_after_payment(): void
    {
        $order = $this->order();
        DB::table('order_lines')->where('order_id', $order)->get()->each(function ($line) {
            $pricing = json_decode($line->pricing, true);
            $pricing['row']['pack'] = true;
            DB::table('order_lines')->where('id', $line->id)->update(['pricing' => json_encode($pricing)]);
        });

        $this->getJson(self::ORDERS."/$order")->assertJsonPath('cancel', null);
        $this->cancel($order)->assertStatus(409)->assertJsonPath('code', 'pack');
        // For the team it is the general manager's decision (F-387).
        $this->actingAs($this->admin, 'api')->getJson(self::ADMIN."/$order")->assertJsonPath('cancellable', false);
        $this->postJson(self::ADMIN."/$order/cancel", ['from' => 'paid', 'reason' => 'ناتوانی'])->assertForbidden();
        $this->assertSame('paid', $this->row($order)->status);
    }

    private function code(array $values = []): int
    {
        return DB::table('discount_codes')->insertGetId($values + [
            'code' => 'ONCE', 'type' => 'fixed', 'value' => 10000, 'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(),
            'max_uses' => 1, 'parts' => '["raw","print","design"]', 'actor_id' => $this->admin->id,
        ]);
    }

    private function orderWithCode(array $product): int
    {
        $this->postJson('/api/v1/cart', $product)->assertOk();
        $this->putJson('/api/v1/cart/checkout/code', ['code' => 'ONCE'])->assertOk();

        return $this->checkout();
    }

    private function assertTaken(int $code, int $count, int $amount): void
    {
        $this->assertDatabaseHas('discount_codes', ['id' => $code, 'taken_count' => $count, 'taken_amount' => $amount]);
    }

    public function test_every_cancellation_gives_the_discount_code_back_once(): void
    {
        $code = $this->code();
        $product = $this->product();
        $first = $this->orderWithCode($product);
        $this->assertTaken($code, 1, 10000);
        $this->cancel($first)->assertOk();
        $this->assertTaken($code, 0, 0);
        $this->cancel($first)->assertStatus(409);
        app(\Modules\Catalog\Services\DiscountCodes::class)->free($first);
        $this->assertTaken($code, 0, 0);

        // The one place is free again although the money of the first order is still owed.
        $second = $this->orderWithCode($product);
        $this->assertTaken($code, 1, 10000);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN."/$second/cancel", ['from' => 'paid', 'reason' => 'خرابی دستگاه'])->assertOk();
        $this->assertTaken($code, 0, 0);
        $this->refund($first, 140000)->assertOk();
        $this->assertTaken($code, 0, 0);
        // Both uses stay in the history, and neither counts as a use any more.
        $this->assertSame(2, DB::table('discount_code_uses')->whereNotNull('freed_at')->count());
        $this->admin->givePermissionTo('catalog.products.update');
        $this->actingAs($this->admin, 'api')->getJson('/api/v1/admin/discount-codes')->assertOk()
            ->assertJsonPath('codes.0.uses', 0)->assertJsonPath('codes.0.discounted', 0)->assertJsonPath('codes.0.deletable', false);
    }

    public function test_the_team_cancels_with_a_reason_and_decides_about_printed_goods(): void
    {
        $product = $this->product();
        $order = $this->order($product);
        $this->act($order, 'start', 'paid');
        $this->act($order, 'approve', 'processing');
        $this->cancel($order)->assertStatus(409)->assertJsonPath('status', 'preparing');
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN."/$order/cancel", ['from' => 'preparing'])
            ->assertJsonValidationErrors('reason');
        $this->postJson(self::ADMIN."/$order/cancel", ['from' => 'processing', 'reason' => 'خرابی دستگاه'])->assertStatus(409);
        $this->postJson(self::ADMIN."/$order/cancel", ['from' => 'preparing', 'reason' => 'خرابی دستگاه'])->assertOk()
            ->assertJsonPath('status', 'refund_due');
        // The goods were already in the print shop.
        $this->assertSame(9, $this->stock($product['variant_id']));
        $this->assertSame(150000, (int) $this->row($order)->refund_toman);
        $this->assertContains('order_cancelled', $this->kinds($this->buyer));
    }

    public function test_a_revision_keeps_the_amount_and_goes_back_to_review(): void
    {
        ['order' => $order, 'project' => $project, 'variant' => $variant] = $this->designOrder();
        $this->postJson(self::ORDERS."/$order/revision")->assertStatus(409);
        $this->askForRevision($order);
        $this->getJson(self::ORDERS."/$order")->assertJsonPath('revision.reason', 'نوشته بیرون از کادر است')
            ->assertJsonPath('cancel.refund', 170000);
        $this->assertNotEmpty($this->getJson(self::ORDERS."/$order")->json('revision.deadline'));
        $line = DB::table('order_lines')->where('order_id', $order)->first();
        $this->deleteJson("/api/v1/editor-projects/$project", ['revision' => 1])->assertStatus(409)->assertJsonPath('code', 'in_order');

        $this->postJson(self::ORDERS."/$order/revision")->assertStatus(422)->assertJsonPath('code', 'unchanged');
        $this->edit($project, fn (array &$item) => $item['pages'][0][0]['x'] = .4, approve: false);
        $this->postJson(self::ORDERS."/$order/revision")->assertStatus(422)->assertJsonPath('code', 'approval');
        // Printing on the back costs more than what was paid.
        $this->edit($project, fn (array &$item) => $item['pages'][1] = $item['pages'][0]);
        $this->postJson(self::ORDERS."/$order/revision")->assertStatus(422)->assertJsonPath('code', 'price');
        $this->assertSame('needs_revision', $this->row($order)->status);
        $this->assertSame($line->print_files, DB::table('order_lines')->where('id', $line->id)->value('print_files'));

        $this->edit($project, fn (array &$item) => $item['pages'][1] = []);
        $this->postJson(self::ORDERS."/$order/revision")->assertOk()->assertJsonPath('status', 'processing');
        $after = DB::table('order_lines')->where('id', $line->id)->first();
        $this->assertNotSame($line->design, $after->design);
        $this->assertNotSame($line->print_files, $after->print_files);
        $this->assertSame([170000, 120000, 5 - 1],
            [(int) $this->row($order)->total_toman, (int) $after->total_toman, $this->stock($variant)]);
        foreach ([$line, $after] as $version) {
            EditorProjects::disk()->assertExists(json_decode($version->print_files, true)[0]['file']);
        }
        $this->assertDatabaseHas('order_events', ['order_id' => $order, 'type' => 'revised']);
    }

    public function test_reminders_come_on_day_three_and_six_and_the_team_hears_after_seven(): void
    {
        $order = $this->order();
        DB::table('orders')->where('id', $order)->update(['status' => 'needs_revision', 'revision_asked_at' => now()]);
        $after = function (int $days) {
            $this->travelTo(Carbon::parse('2026-12-29 09:00:00')->addDays($days));
            app(OrderWorkflow::class)->sweep();
            app(OrderWorkflow::class)->sweep();
        };
        $count = fn (User $user, string $kind) => $this->kinds($user)->filter(fn ($value) => $value === $kind)->count();
        foreach ([2 => [0, 0], 3 => [1, 0], 5 => [1, 0], 6 => [2, 0], 7 => [2, 1], 9 => [2, 1]] as $days => [$reminders, $team]) {
            $after($days);
            $this->assertSame([$reminders, $team], [$count($this->buyer, 'revision_reminder'), $count($this->admin, 'admin_revision_overdue')], "day $days");
        }
        $this->assertSame('needs_revision', $this->row($order)->status);
    }

    public function test_order_again_adds_one_of_each_at_todays_price_and_names_what_is_gone(): void
    {
        $kept = $this->product();
        $gone = $this->product();
        $this->postJson('/api/v1/cart', $kept)->assertOk();
        $this->postJson('/api/v1/cart', $kept)->assertOk();
        $order = $this->order($gone);
        $this->postJson(self::ORDERS."/$order/reorder")->assertStatus(409);
        DB::table('orders')->where('id', $order)->update(['status' => 'delivered']);
        DB::table('catalog_variants')->where('id', $gone['variant_id'])->update(['stock' => 0]);
        $this->rates(ProductModel::findOrFail(DB::table('catalog_variants')->where('id', $kept['variant_id'])->value('product_model_id')), 130000, 2);

        $this->postJson(self::ORDERS."/$order/reorder")->assertOk()->assertJsonPath('added', 1)
            ->assertJsonPath('unavailable.0.reason', 'stock');
        $this->getJson('/api/v1/cart')->assertJsonCount(1, 'lines')->assertJsonPath('lines.0.quantity', 1)
            ->assertJsonPath('lines.0.unit', 130000);
    }

    public function test_a_design_is_ordered_again_as_it_was_ordered(): void
    {
        ['order' => $order, 'project' => $project, 'variant' => $variant] = $this->designOrder();
        DB::table('orders')->where('id', $order)->update(['status' => 'delivered']);
        $ordered = DB::table('order_lines')->where('order_id', $order)->first();

        $this->postJson(self::ORDERS."/$order/reorder")->assertOk()->assertJsonPath('added', 1);
        $line = DB::table('cart_lines')->where('user_id', $this->buyer->id)->first();
        $this->assertSame([$project, $variant, (int) $ordered->print_revision], [$line->project_id, (int) $line->variant_id, (int) $line->print_revision]);
        $this->getJson('/api/v1/cart')->assertJsonPath('lines.0.unit', 120000);

        $this->deleteJson('/api/v1/cart')->assertOk();
        DB::table('cart_lines')->delete();
        DB::table('editor_projects')->delete();
        $this->postJson(self::ORDERS."/$order/reorder")->assertOk()->assertJsonPath('added', 0)
            ->assertJsonPath('unavailable.0.reason', 'design');
    }

    public function test_a_contact_message_opened_from_an_order_keeps_its_number(): void
    {
        $this->postJson('/api/fa/v1/contact', ['name' => 'خریدار', 'email' => 'buyer@example.test', 'body' => 'بسته خراب است',
            'order_number' => 42])->assertCreated();
        $this->assertDatabaseHas('contacts', ['order_number' => 42]);
        $this->postJson('/api/fa/v1/contact', ['name' => 'x', 'email' => 'x@example.test', 'body' => 'y', 'order_number' => 'abc'])
            ->assertUnprocessable();
    }
}
