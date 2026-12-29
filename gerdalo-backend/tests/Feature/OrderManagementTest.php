<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\EditorProjects;
use Modules\Catalog\Services\Orders\OrderArtwork;
use Modules\Catalog\Services\Orders\OrderWorkflow;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

/** Step 22: a paid order travels to delivery, with a print brief and a print shop (F-376 to F-386). */
final class OrderManagementTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const ADMIN = '/api/v1/admin/orders';

    private const CANCEL = ['reason' => 'changed_mind', 'fee' => 0];

    private User $buyer;

    private User $admin;

    private int $variant;

    protected function setUp(): void
    {
        parent::setUp();
        // Tuesday 29 December 2026, 12:00 in Tehran.
        $this->travelTo(Carbon::parse('2026-12-29 08:30:00'));
        Storage::fake('catalog_print_files');
        $this->buyer = $this->buyer();
        $this->admin = $this->admin('admin@example.test', 'view', 'update', 'approve', 'export');
    }

    private function buyer(): User
    {
        $user = User::create(['first_name' => 'Sorour', 'last_name' => 'Privatename', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        $user->forceFill(['national_id' => '0012345679', 'birth_date' => '1990-01-01', 'gender' => 'female',
            'phone' => User::where('phone', '09121234567')->exists() ? '0912'.random_int(2000000, 9999999) : '09121234567'])->save();

        return $user;
    }

    private function admin(string $email, string ...$actions): User
    {
        $admin = User::create(['first_name' => 'Panel', 'last_name' => 'Worker', 'type' => 'admin', 'user_type' => 'Admin',
            'is_active' => true, 'email' => $email, 'password' => bcrypt('x')]);
        $admin->givePermissionTo(array_map(fn ($action) => "panel.orders.$action", $actions));

        return $admin;
    }

    /** A paid order; with $design its line carries the buyer's own print files. */
    private function order(bool $design = false, string $method = 'post'): int
    {
        $category = Category::firstOrCreate(['slug' => 'mugs'], ['name' => 'mugs', 'is_active' => true,
            'model_defaults' => ['notes' => 'چاپ حرارتی']]);
        $slug = 'p'.Str::random(6);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => $slug, 'slug' => "$slug-model"]);
        $this->variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => $slug,
            'price_toman' => 100000, 'stock' => 9, 'is_active' => true, 'selection_enabled' => true]);
        $project = null;
        if ($design) {
            $project = (string) Str::uuid();
            $folder = EditorProjects::folder($project)."/print/1";
            EditorProjects::disk()->put("$folder/0-0.png", $this->png());
            EditorProjects::disk()->put("$folder/brief.json", json_encode([['item' => 0, 'page' => 0, 'name' => 'Front',
                'width_cm' => 20, 'height_cm' => 10, 'layers' => [['x_cm' => 10, 'y_cm' => 5, 'width_cm' => 8, 'height_cm' => 4, 'angle' => 0]]]]));
        }
        $delivery = $method === 'courier'
            ? ['method_id' => $this->courier(), 'kind' => 'courier', 'name' => ['fa' => 'پیک', 'en' => 'Courier'], 'from' => null,
                'to' => null, 'date' => '2026-12-30', 'slot' => ['key' => '09:00-12:00', 'from' => '09:00', 'to' => '12:00']]
            : ['method_id' => 1, 'kind' => 'post', 'name' => ['fa' => 'پست', 'en' => 'Post'], 'from' => '2026-12-31',
                'to' => '2027-01-03', 'date' => null, 'slot' => null];
        $order = new Order;
        $order->forceFill([
            'user_id' => $this->buyer->id, 'status' => 'paid', 'total_toman' => 150000, 'quote' => Str::random(40), 'paid_at' => now(),
            'due_date' => $delivery['date'] ?? $delivery['to'],
            'amounts' => ['goods' => 100000, 'original' => 100000, 'product_discount' => 0, 'code_discount' => 0,
                'shipping' => 50000, 'payable' => 150000],
            'snapshot' => [
                'recipient' => ['name' => 'Sorour Privatename', 'phone' => '09121234567'],
                'address' => ['id' => 1, 'province' => ['name' => 'Tehran'], 'city' => ['name' => 'Tehran'], 'address_line' => 'Secretstreet 12'],
                'delivery' => $delivery, 'code' => null,
            ],
        ])->save();
        DB::table('order_lines')->insert([
            'order_id' => $order->id, 'cart_line_id' => (string) Str::uuid(), 'variant_id' => $this->variant,
            'source_variant_id' => $this->variant, 'project_id' => $project, 'print_revision' => $project ? 1 : null,
            'label' => json_encode(['fa' => ['name' => 'ماگ', 'color' => 'سفید', 'size' => null, 'color_key' => 'white'], 'image' => null]),
            'quantity' => 1, 'unit_toman' => 100000, 'original_toman' => 100000, 'total_toman' => 100000,
            'pricing' => json_encode(['exact' => ['production' => '80000', 'design' => '0', 'platform' => '10000',
                'packaging' => '5000', 'variable' => '5000']]),
        ]);

        return $order->id;
    }

    private function courier(): int
    {
        return DB::table('shipping_methods')->insertGetId(['kind' => 'courier', 'name_fa' => 'پیک', 'name_en' => 'Courier',
            'cost' => 50000, 'days_min' => 1, 'days_max' => 1, 'weekdays' => json_encode([1, 2, 3, 4, 5, 6, 7]),
            'slots' => json_encode([['key' => '09:00-12:00', 'from' => '09:00', 'to' => '12:00', 'capacity' => 1]])]);
    }

    private function png(int $red = 200): string
    {
        $image = imagecreatetruecolor(200, 100);
        imagefill($image, 0, 0, imagecolorallocate($image, $red, 30, 30));
        ob_start();
        imagepng($image);

        return ob_get_clean();
    }

    private function printer(array $models = []): int
    {
        return DB::table('printers')->insertGetId(['name' => 'چاپ مهر', 'phone' => '02112345678', 'address' => 'تهران',
            'models' => json_encode($models), 'is_active' => true]);
    }

    private function act(int $order, string $action, string $from, array $data = [])
    {
        return $this->actingAs($this->admin, 'api')->postJson(self::ADMIN."/$order/actions", compact('action', 'from') + $data);
    }

    private function statusOf(int $order): string
    {
        return DB::table('orders')->where('id', $order)->value('status');
    }

    private function notices(User $user): \Illuminate\Support\Collection
    {
        return $user->notifications()->get()->pluck('data');
    }

    public function test_the_sample_working_day_runs_from_review_to_sent(): void
    {
        $orders = [$this->order(true), $this->order(true), $this->order(true), $this->order(true)];
        $printer = $this->printer();
        $this->actingAs($this->admin, 'api')->getJson(self::ADMIN.'?status=paid')->assertOk()
            ->assertJsonPath('total', 4)->assertJsonPath('attention.review', 4);

        $rows = fn (array $ids, string $from) => array_map(fn ($id) => ['id' => $id, 'from' => $from], $ids);
        $this->postJson(self::ADMIN.'/bulk', ['action' => 'start', 'orders' => $rows($orders, 'paid')])->assertOk()
            ->assertJsonPath('results.3.ok', true);
        $three = array_slice($orders, 0, 3);
        foreach ($three as $id) $this->act($id, 'approve', 'processing')->assertOk()->assertJsonPath('brief', true);
        $this->act($orders[3], 'revise', 'processing')->assertUnprocessable();
        $this->act($orders[3], 'revise', 'processing', ['reason' => 'نوشته بیرون از کادر است'])->assertOk();
        $this->assertSame('needs_revision', $this->statusOf($orders[3]));
        $this->assertStringContainsString('نوشته بیرون از کادر است',
            $this->notices($this->buyer)->firstWhere('kind', 'revision_required')['body']['fa']);

        foreach ($three as $id) {
            $this->putJson(self::ADMIN."/$id/printer", ['printer_id' => $printer])->assertOk();
            $link = $this->postJson(self::ADMIN."/$id/brief/link")->assertOk()->json('url');
            auth('api')->forgetUser();
            $pdf = $this->get($link)->assertOk()->assertHeader('Content-Type', 'application/pdf')->streamedContent();
            $this->assertStringStartsWith('%PDF', $pdf);
            $this->actingAs($this->admin, 'api');
        }

        // Post needs a tracking code; the rows with one go through.
        $this->act($three[0], 'ship', 'preparing')->assertUnprocessable();
        $this->postJson(self::ADMIN.'/tracking', ['rows' => array_map(fn ($id) => ['id' => $id, 'code' => "TRK$id"], [...$three, $orders[3]])])
            ->assertOk()->assertJsonPath('results.0.ok', true)->assertJsonPath('results.2.ok', true)->assertJsonPath('results.3.ok', false);
        foreach ($three as $id) $this->assertDatabaseHas('orders', ['id' => $id, 'status' => 'shipped', 'tracking_code' => "TRK$id"]);
        $this->assertNotNull(DB::table('orders')->where('id', $three[0])->value('shipped_at'));
        $this->assertCount(3, $this->notices($this->buyer)->where('kind', 'order_status')
            ->filter(fn ($notice) => str_contains($notice['body']['fa'], 'ارسال‌شده')));

        $events = $this->getJson(self::ADMIN."/{$three[0]}")->assertOk()->json('events');
        $this->assertSame(['ship', 'note', 'printer', 'approve', 'start'], array_column($events, 'type'));
        $this->assertSame('Panel Worker', $events[0]['actor']);
        $this->act($three[0], 'deliver', 'shipped')->assertOk();
        $this->assertSame('delivered', $this->statusOf($three[0]));
    }

    public function test_a_status_goes_back_only_with_a_reason_and_a_stale_page_changes_nothing(): void
    {
        $order = $this->order();
        $this->act($order, 'start', 'paid')->assertOk();
        // A colleague whose page still shows "paid" gets the new status, not a second change.
        $this->act($order, 'start', 'paid')->assertStatus(409)->assertJsonPath('status', 'processing');
        $this->act($order, 'ship', 'processing', ['tracking' => '1'])->assertStatus(409);
        $this->act($order, 'back', 'processing')->assertUnprocessable();
        $this->act($order, 'back', 'processing', ['reason' => 'اشتباه'])->assertOk();
        $this->assertSame('paid', $this->statusOf($order));
        // A ready or plain order has no design of the buyer to send back.
        $this->act($order, 'start', 'paid')->assertOk();
        $this->act($order, 'revise', 'processing', ['reason' => 'x'])->assertUnprocessable();
        $this->assertDatabaseCount('order_events', 3);
    }

    public function test_the_brief_holds_the_work_and_none_of_the_customer(): void
    {
        $order = $this->order(true);
        $this->act($order, 'start', 'paid')->assertOk();
        $this->act($order, 'approve', 'processing')->assertOk()->assertJsonPath('brief', true);
        $pdf = $this->actingAs($this->admin, 'api')->get(self::ADMIN."/$order/brief")->assertOk()->streamedContent();

        $this->assertStringContainsString('/EmbeddedFile', $pdf);
        // The text of a PDF is compressed and re-encoded, so every stream is opened and compared.
        preg_match_all('/stream\r?\n(.*?)\r?\nendstream/s', $pdf, $streams);
        $open = $pdf.implode('', array_map(fn ($stream) => (string) @gzuncompress($stream), $streams[1]));
        foreach (['Sorour', 'Privatename', 'Secretstreet', '09121234567', '9121234567'] as $private) {
            $this->assertStringNotContainsString($private, $open);
            $this->assertStringNotContainsString(mb_convert_encoding($private, 'UTF-16BE'), $open);
        }
        // The builder is only given order lines; its source never reads the buyer.
        $source = file_get_contents(base_path('Modules/Catalog/Services/Orders/PrintBrief.php'));
        foreach (['snapshot', "'users'", 'recipient', 'user_id'] as $field) $this->assertStringNotContainsString($field, $source);

        // Back from preparing, the link of the old approval stops working.
        $link = $this->postJson(self::ADMIN."/$order/brief/link")->assertOk()->json('url');
        $this->get($link.'x')->assertForbidden();
        $this->act($order, 'back', 'preparing', ['reason' => 'x'])->assertOk();
        auth('api')->forgetUser();
        $this->get($link)->assertNotFound();
    }

    public function test_a_failed_brief_keeps_the_approval_and_can_be_built_again(): void
    {
        $order = $this->order(true);
        $this->act($order, 'start', 'paid')->assertOk();
        $project = DB::table('order_lines')->where('order_id', $order)->value('project_id');
        $source = EditorProjects::folder($project).'/print/1/brief.json';
        $saved = EditorProjects::disk()->get($source);
        EditorProjects::disk()->delete($source);

        $this->act($order, 'approve', 'processing')->assertOk()->assertJsonPath('brief', false);
        $this->assertSame('preparing', $this->statusOf($order));
        $this->assertNotNull(DB::table('orders')->where('id', $order)->value('brief_error'));
        $this->postJson(self::ADMIN."/$order/brief/link")->assertUnprocessable();

        EditorProjects::disk()->put($source, $saved);
        $this->postJson(self::ADMIN."/$order/brief")->assertOk()->assertJsonPath('built', true);
        $this->assertNull(DB::table('orders')->where('id', $order)->value('brief_error'));
    }

    public function test_later_edits_of_the_design_never_reach_the_order(): void
    {
        $order = $this->order(true);
        app(OrderArtwork::class)->freeze($order);
        $line = DB::table('order_lines')->where('order_id', $order)->first();
        $file = json_decode($line->print_files, true)[0]['file'];
        $before = EditorProjects::disk()->get($file);

        // The design is redrawn and then deleted altogether.
        EditorProjects::disk()->put(EditorProjects::folder($line->project_id).'/print/1/0-0.png', $this->png(10));
        EditorProjects::disk()->deleteDirectory(EditorProjects::folder($line->project_id));
        app(OrderArtwork::class)->freeze($order);

        $this->assertSame($before, EditorProjects::disk()->get($file));
        $got = $this->actingAs($this->admin, 'api')->get(self::ADMIN."/$order/lines/{$line->id}/0/file")->assertOk();
        $this->assertSame($before, $got->streamedContent());
    }

    public function test_only_the_first_of_a_cancel_and_an_approval_is_recorded(): void
    {
        $first = $this->order();
        $second = $this->order();
        foreach ([$first, $second] as $id) $this->act($id, 'start', 'paid')->assertOk();

        $this->actingAs($this->buyer, 'api')->postJson("/api/fa/v1/account/orders/$first/cancel", self::CANCEL)
            ->assertOk()->assertJsonPath('status', 'refund_due');
        $this->act($first, 'approve', 'processing')->assertStatus(409)->assertJsonPath('status', 'refund_due');
        $this->assertNull(DB::table('orders')->where('id', $first)->value('brief_built_at'));

        $this->act($second, 'approve', 'processing')->assertOk();
        $this->actingAs($this->buyer, 'api')->postJson("/api/fa/v1/account/orders/$second/cancel", self::CANCEL)
            ->assertStatus(409)->assertJsonPath('status', 'preparing');
        $this->assertSame('preparing', $this->statusOf($second));
    }

    public function test_cancelling_returns_the_goods_and_the_courier_place_and_only_the_owner_may(): void
    {
        $order = $this->order(method: 'courier');
        DB::table('shipping_slot_bookings')->insert(['method_id' => DB::table('shipping_methods')->value('id'),
            'order_id' => $order, 'date' => '2026-12-30', 'slot' => '09:00-12:00']);
        $stock = fn () => (int) DB::table('catalog_variants')->where('id', $this->variant)->value('stock');

        $this->actingAs($this->buyer(), 'api')->postJson("/api/fa/v1/account/orders/$order/cancel", self::CANCEL)->assertNotFound();
        $this->actingAs($this->buyer, 'api')->postJson("/api/fa/v1/account/orders/$order/cancel", self::CANCEL)->assertOk();
        $this->assertSame(10, $stock());
        $this->assertDatabaseCount('shipping_slot_bookings', 0);
        $this->postJson("/api/fa/v1/account/orders/$order/cancel", self::CANCEL)->assertStatus(409);
        $this->assertSame(10, $stock());
    }

    public function test_the_parcel_question_goes_out_after_ten_days_and_silence_reaches_the_team(): void
    {
        [$yes, $no, $silent] = [$this->order(), $this->order(), $this->order()];
        foreach ([$yes, $no, $silent] as $id) {
            DB::table('orders')->where('id', $id)->update(['status' => 'shipped', 'shipped_at' => now()]);
        }
        $sweep = fn () => app(OrderWorkflow::class)->sweep();
        $asked = fn () => $this->notices($this->buyer)->where('kind', 'delivery_check')->count();

        $this->travel(9)->days();
        $sweep();
        $this->assertSame(0, $asked());
        $this->travel(1)->days();
        $sweep();
        $sweep();
        $this->assertSame(3, $asked());
        $this->actingAs($this->buyer, 'api')->getJson('/api/fa/v1/account/orders')
            ->assertJsonPath('data.0.delivery_question', true);

        $this->postJson("/api/fa/v1/account/orders/$yes/delivery", ['received' => true])->assertOk()->assertJsonPath('status', 'delivered');
        $this->postJson("/api/fa/v1/account/orders/$no/delivery", ['received' => false])->assertOk()->assertJsonPath('status', 'shipped');
        $this->assertSame(1, $this->notices($this->admin)->where('kind', 'admin_delivery')->count());
        $this->travel(2)->days();
        $sweep();
        $this->assertSame(1, $this->notices($this->admin)->where('kind', 'admin_delivery')->count());
        $this->travel(1)->days();
        $sweep();
        $sweep();
        $this->assertSame(2, $this->notices($this->admin)->where('kind', 'admin_delivery')->count());

        $this->actingAs($this->admin, 'api')->getJson(self::ADMIN.'?follow_up=1')->assertJsonPath('total', 2);
        $this->postJson(self::ADMIN."/$silent/follow-up", ['body' => 'تماس گرفتم، فردا می‌رسد'])->assertOk();
        $this->getJson(self::ADMIN.'?follow_up=1')->assertJsonPath('total', 1);
        $this->assertSame('shipped', $this->statusOf($silent));
    }

    public function test_a_full_courier_time_is_shown_and_given_a_new_one(): void
    {
        $order = $this->order(method: 'courier');
        DB::table('orders')->where('id', $order)->update(['problem' => 'slot']);
        $this->actingAs($this->admin, 'api')->getJson(self::ADMIN)->assertJsonPath('attention.slot', 1)
            ->assertJsonPath('data.0.slot_full', true);
        $this->getJson(self::ADMIN."/$order")->assertJsonPath('slot_full', true)->assertJsonPath('delivery.days.1.date', '2026-12-30');
        $method = DB::table('shipping_methods')->value('id');
        DB::table('shipping_slot_bookings')->insert(['method_id' => $method, 'order_id' => $this->order(), 'date' => '2026-12-30', 'slot' => '09:00-12:00']);

        $this->putJson(self::ADMIN."/$order/courier", ['date' => '2026-12-30', 'slot' => '09:00-12:00'])->assertUnprocessable();
        $this->putJson(self::ADMIN."/$order/courier", ['date' => '2026-12-31', 'slot' => '09:00-12:00'])->assertOk();
        $this->assertDatabaseHas('shipping_slot_bookings', ['order_id' => $order]);
        $this->assertDatabaseHas('orders', ['id' => $order, 'problem' => null]);
        $this->getJson(self::ADMIN)->assertJsonPath('attention.slot', 0);
    }

    public function test_the_address_changes_within_the_city_until_the_parcel_leaves(): void
    {
        $order = $this->order();
        $data = ['recipient_name' => 'Other', 'recipient_phone' => '09350000000', 'address_line' => 'New line 4'];
        $this->actingAs($this->admin, 'api')->putJson(self::ADMIN."/$order/address", $data)->assertOk();
        $this->getJson(self::ADMIN."/$order")->assertJsonPath('address.address_line', 'New line 4')
            ->assertJsonPath('address.city', 'Tehran')->assertJsonPath('recipient.name', 'Other')
            ->assertJsonPath('amounts.payable', 150000)->assertJsonPath('net.production', 80000);
        $this->assertStringNotContainsString('New line 4', (string) DB::table('order_events')->value('body'));
        DB::table('orders')->where('id', $order)->update(['status' => 'shipped']);
        $this->putJson(self::ADMIN."/$order/address", $data)->assertStatus(409);
    }

    public function test_print_shops_are_kept_and_every_action_asks_its_permission(): void
    {
        $order = $this->order();
        $model = DB::table('catalog_variants')->where('id', $this->variant)->value('product_model_id');
        DB::table('product_models')->where('id', $model)->update(['raw_status' => 'published']);
        $shop = ['name' => 'چاپ مهر', 'phone' => '02112345678', 'address' => 'تهران', 'models' => [$model], 'is_active' => true];
        $id = $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/printers', $shop)->assertOk()->json('id');
        $this->putJson(self::ADMIN."/printers/$id", ['name' => 'چاپ نو'] + $shop)->assertOk();
        $this->getJson(self::ADMIN.'/printers')->assertJsonPath('printers.0.name', 'چاپ نو')->assertJsonPath('models.0.id', $model);
        $this->getJson(self::ADMIN."/$order")->assertJsonPath('printers.0.covers', true);

        $viewer = $this->admin('viewer@example.test', 'view');
        $this->actingAs($viewer, 'api')->getJson(self::ADMIN)->assertOk();
        $this->postJson(self::ADMIN."/$order/actions", ['action' => 'start', 'from' => 'paid'])->assertForbidden();
        $this->postJson(self::ADMIN.'/printers', $shop)->assertForbidden();
        $this->getJson(self::ADMIN."/$order/brief")->assertForbidden();
        $editor = $this->admin('editor@example.test', 'view', 'update');
        $this->actingAs($editor, 'api')->postJson(self::ADMIN."/$order/actions", ['action' => 'approve', 'from' => 'processing'])->assertForbidden();
        $this->postJson(self::ADMIN.'/bulk', ['action' => 'approve', 'orders' => [['id' => $order, 'from' => 'processing']]])->assertForbidden();
        $this->actingAs($this->buyer, 'api')->getJson(self::ADMIN)->assertForbidden();
        auth('api')->forgetUser();
        $this->getJson("/api/v1/print-briefs/$order")->assertForbidden();
    }
}
