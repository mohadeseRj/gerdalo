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
use Modules\Catalog\Services\Orders\DesignJobs;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Tests\TestCase;

/** Step 26: from the call with the buyer to a printed, approved design (F-286 to F-289, F-354 to F-357, F-387, F-388). */
final class DesignJobTest extends TestCase
{
    use RefreshDatabase;

    private const CART = '/api/v1/cart';

    private const STUDIO = '/api/fa/v1/designer';

    private const ACCOUNT = '/api/fa/v1/account';

    private const PANEL = '/api/v1/admin/design-orders';

    private int $buyers = 0;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('catalog_print_files');
        // Tuesday 29 December 2026, 12:00 in Tehran.
        $this->travelTo(Carbon::parse('2026-12-29 08:30:00'));
    }

    private function buyer(): User
    {
        $user = User::create(['first_name' => 'Sara', 'last_name' => 'Customer', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        $user->forceFill(['national_id' => '0012345679', 'birth_date' => '1990-01-01', 'gender' => 'female',
            'phone' => $this->buyers++ ? '0912'.random_int(2000000, 9999999) : '09121112233'])->save();

        return $user;
    }

    private function designer(string $name = 'Nima', bool $accepts = true): User
    {
        $user = User::create(['first_name' => $name, 'last_name' => 'Designer', 'type' => 'designer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        $user->forceFill(['designer_status' => 'approved', 'email_verified_at' => now(), 'accepts_custom_work' => $accepts])->save();
        $user->assignRole('designer');

        return $user;
    }

    private function admin(string ...$permissions): User
    {
        $admin = User::create(['first_name' => 'Panel', 'last_name' => 'Worker', 'type' => 'admin', 'user_type' => 'Admin',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('x')]);
        $admin->givePermissionTo($permissions ?: ['panel.custom_orders.view', 'panel.custom_orders.update',
            'panel.custom_orders.approve', 'panel.orders.view', 'panel.orders.update', 'panel.orders.approve', 'panel.orders.export']);

        return $admin;
    }

    private function as(User $user): static
    {
        return $this->actingAs($user, 'api');
    }

    /** A published mug with one print area of 20 by 10 cm and a print tariff of 40,000. */
    private function raw(string $slug = 'mug'): array
    {
        $category = Category::create(['slug' => "$slug-category", 'name' => "$slug-category", 'is_active' => true]);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => $slug, 'slug' => $slug]);
        $model->forceFill(['raw_status' => 'published', 'price_ready' => true, 'price_revision' => 1,
            'raw_settings' => ['area_details' => [['side' => 'front', 'fee_toman' => 40000]]]])->save();
        DB::table('catalog_model_print_areas')->insert(['product_model_id' => $model->id, 'name' => 'روبه‌رو', 'width_mm' => 200,
            'height_mm' => 100, 'safe_margin_mm' => 0, 'pixel_width' => 2000, 'pixel_height' => 1000, 'position' => 0]);
        DB::table('catalog_price_versions')->insert(['model_id' => $model->id, 'revision' => 1, 'editor' => 'test',
            'created_at' => now(), 'rates' => json_encode([
                'production' => [['from' => 1, 'amount' => 250000], ['from' => 20, 'amount' => 200000]], 'design' => [],
                'platform' => [['from' => 1, 'amount' => 0]], 'packaging' => [['from' => 1, 'amount' => 0]],
                'rate' => 0, 'factor' => 100, 'include_print' => false, 'additions' => [],
            ])]);
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => "$slug-1",
            'price_toman' => 250000, 'stock' => 100, 'is_active' => true, 'selection_enabled' => true, 'color' => 'white']);
        $pack = DB::table('design_packs')->insertGetId(['name_fa' => 'پک طراحی', 'name_en' => 'Design pack', 'price_toman' => 500000,
            'categories' => json_encode([$category->id]), 'models' => '[]', 'is_active' => true]);

        return ['model' => $model->id, 'variant' => $variant, 'pack' => $pack];
    }

    private function add(array $raw, int $quantity = 1): void
    {
        $this->postJson(self::CART.'/packs', ['variant_id' => $raw['variant'], 'pack_id' => $raw['pack'], 'urgent' => false,
            'quantity' => $quantity, 'expected' => 250000, 'expected_pack' => 500000])->assertOk();
    }

    /** The signed-in buyer pays whatever is in the cart. */
    private function payCart(): Order
    {
        $user = auth('api')->user();
        if (!$user->marketplaceAddresses()->exists()) {
            $user->marketplaceAddresses()->create(['province_id' => 1, 'city_id' => 1, 'is_default' => true,
                'details' => ['address_line' => 'خیابان مدرسه ۱۲', 'recipient_is_other' => false]]);
        }
        $method = DB::table('shipping_methods')->value('id') ?? DB::table('shipping_methods')->insertGetId([
            'kind' => 'post', 'name_fa' => 'پست', 'name_en' => 'Post', 'cost' => 50000, 'days_min' => 1, 'days_max' => 3,
        ]);
        $this->postJson(self::CART.'/reserve')->assertOk();
        $this->putJson(self::CART.'/shipping', ['method_id' => $method])->assertOk();
        $quote = $this->getJson(self::CART.'/checkout')->assertOk()->json('quote');
        $url = $this->postJson(self::CART.'/checkout/pay', ['quote' => $quote])->assertOk()->json('url');
        $back = $this->post('/api/v1/payments/test-gateway/'.basename($url), ['outcome' => 'paid'])->assertRedirect()->headers->get('Location');
        $this->get($back)->assertRedirect();

        return Order::latest('id')->firstOrFail();
    }

    /** A paid order with a mug and its pack, with the contact form filled. */
    private function order(?User $buyer = null, ?array $raw = null, int $quantity = 1): array
    {
        $buyer ??= $this->buyer();
        $raw ??= $this->raw('mug'.Str::lower(Str::random(4)));
        $this->as($buyer);
        $this->add($raw, $quantity);
        $order = $this->payCart();
        $this->postJson(self::ACCOUNT."/orders/$order->id/design-contact",
            ['phone' => '09351234567', 'messenger' => 'bale', 'handle' => '@sara_school'])->assertOk();

        return [$order, $buyer, $raw];
    }

    private function job(User $admin, Order $order): array
    {
        return $this->as($admin)->getJson(self::PANEL."/$order->id")->assertOk()->json('jobs.0');
    }

    private function send(User $admin, Order $order, string $method, string $path, array $data = [])
    {
        $job = $this->job($admin, $order);

        return $this->json($method, self::PANEL."/$order->id/jobs/{$job['id']}$path", $data + ['revision' => $job['revision']]);
    }

    private function refer(User $admin, Order $order, User $designer, array $extra = [])
    {
        return $this->send($admin, $order, 'POST', '/assign', $extra + [
            'designer_id' => $designer->id, 'deadline' => now()->addDays(3)->toIso8601ZuluString(), 'fee_toman' => 300000,
        ]);
    }

    /** Brief saved, referred and accepted. */
    private function designing(): array
    {
        [$order, $buyer] = $this->order();
        $admin = $this->admin();
        $designer = $this->designer();
        $this->send($admin, $order, 'PUT', '', ['contact_result' => 'تماس گرفته شد', 'brief' => 'ماگ‌های کلاس سوم', 'places' => [0]])->assertOk();
        $this->refer($admin, $order, $designer)->assertOk();
        $job = $this->job($admin, $order)['id'];
        $this->as($designer)->postJson(self::STUDIO."/jobs/$job/accept")->assertOk();

        return [$order, $buyer, $admin, $designer, $job];
    }

    public function test_disabling_a_designer_transfers_open_work_and_preserves_the_order(): void
    {
        [$order, , $admin, $first, $job] = $this->designing();
        $second = $this->designer('Second');
        $admin->givePermissionTo('designers.disable');
        $url = "/api/v1/admin/designers/$first->id/disable";
        $this->as($admin)->postJson($url)->assertStatus(422);
        $this->as($admin)->postJson($url, ['replacement' => $second->id])->assertOk();
        $this->assertSame($second->id, DB::table('design_assignments')->where('job_id', $job)->latest('id')->value('designer_id'));
        $this->assertSame('paid', $order->refresh()->status);
        $this->as($first->refresh())->getJson(self::STUDIO.'/jobs')->assertForbidden();
        $this->as($second)->postJson(self::STUDIO."/jobs/$job/accept")->assertOk();
    }

    private function upload(User $designer, int $job, int $width = 1800, int $height = 900, array $extra = [])
    {
        return $this->as($designer)->post(self::STUDIO."/jobs/$job/versions", $extra + [
            'preview' => UploadedFile::fake()->image('preview.png', 400, 200),
            'files' => [0 => UploadedFile::fake()->image('print.png', $width, $height)],
        ], ['Accept' => 'application/json']);
    }

    private function approve(User $admin, Order $order, bool $client = true, bool $print = true)
    {
        return $this->send($admin, $order, 'POST', '/approvals',
            ['version' => $this->job($admin, $order)['versions'][0]['id'], 'client' => $client, 'print' => $print]);
    }

    private function printOrder(User $admin, Order $order)
    {
        $status = $order->refresh()->status;
        if ($status === 'paid') $this->as($admin)->postJson("/api/v1/admin/orders/$order->id/actions", ['action' => 'start', 'from' => 'paid'])->assertOk();

        return $this->as($admin)->postJson("/api/v1/admin/orders/$order->id/actions", ['action' => 'approve', 'from' => 'processing']);
    }

    /** F-357 and F-388: urgent mugs for a school, a first version sent back, the second approved and printed. */
    public function test_the_school_mugs_go_from_the_call_to_the_print_shop(): void
    {
        $buyer = $this->buyer();
        $raw = $this->raw();
        DB::table('design_pack_settings')->where('id', 1)->update(['rush_toman' => 150000]);
        $this->as($buyer)->postJson(self::CART.'/packs', ['variant_id' => $raw['variant'], 'pack_id' => $raw['pack'], 'urgent' => true,
            'quantity' => 20, 'expected' => 250000, 'expected_pack' => 650000])->assertOk();
        $order = $this->payCart();
        $admin = $this->admin();
        $designer = $this->designer();

        // Without contact details the team writes them after calling the account's mobile.
        $this->as($admin)->getJson(self::PANEL)->assertOk()->assertJsonPath('columns.contact.0.order', $order->id)
            ->assertJsonPath('columns.contact.0.urgent', true);
        $this->refer($admin, $order, $designer)->assertStatus(422)->assertJsonValidationErrors('designer_id');
        $this->as($admin)->putJson(self::PANEL."/$order->id/contact",
            ['phone' => '۰۹۱۲۱۱۱۲۲۳۳', 'messenger' => 'bale', 'handle' => '@sara_school'])->assertOk();
        $this->getJson(self::PANEL."/$order->id")->assertOk()->assertJsonPath('stage', 'coordination')
            ->assertJsonPath('contact.phone', '09121112233');

        $this->send($admin, $order, 'PUT', '', ['contact_result' => 'در بله هماهنگ شد', 'brief' => 'نام کلاس زیر نشان مدرسه', 'places' => [0]])->assertOk();
        $this->refer($admin, $order, $designer)->assertOk();
        $job = $this->job($admin, $order)['id'];
        $this->as($designer)->getJson(self::STUDIO.'/jobs')->assertOk()->assertJsonPath('data.0.status', 'new')
            ->assertJsonPath('data.0.urgent', true)->assertJsonPath('data.0.fee', 300000);
        $this->postJson(self::STUDIO."/jobs/$job/accept")->assertOk();
        $this->postJson(self::STUDIO."/jobs/$job/questions", ['question' => 'رنگ مدرسه چیست؟'])->assertOk();
        $question = $this->job($admin, $order)['questions'][0]['id'];
        $this->as($admin)->putJson(self::PANEL."/$order->id/jobs/$job/questions/$question", ['answer' => 'سرمه‌ای'])->assertOk();
        $this->as($designer)->getJson(self::STUDIO."/jobs/$job")->assertOk()->assertJsonPath('questions.0.answer', 'سرمه‌ای')
            ->assertJsonPath('places.0.width_mm', 200)->assertJsonPath('items.0.quantity', 20);

        $this->upload($designer, $job)->assertOk();
        $this->send($admin, $order, 'POST', '/changes', ['comment' => 'نام کلاس بزرگ‌تر شود'])->assertOk();
        $this->as($designer)->getJson(self::STUDIO."/jobs/$job")->assertOk()->assertJsonPath('status', 'changes')
            ->assertJsonPath('versions.0.comment', 'نام کلاس بزرگ‌تر شود');
        $this->upload($designer, $job)->assertOk();
        $this->assertSame(2, $this->job($admin, $order)['versions'][0]['number']);
        $this->printOrder($admin, $order)->assertStatus(422)->assertJsonValidationErrors('design');
        $this->approve($admin, $order)->assertOk();

        $done = $this->job($admin, $order);
        $this->assertSame(['approved', 2], [$done['state'], count($done['versions'])]);
        $this->assertSame('Panel Worker', $done['versions'][0]['client']['by']);
        // The fee of the job is released with the final approval (F-356).
        $this->assertSame(['approved', 300000], [$done['assignments'][0]['status'], $done['assignments'][0]['fee']]);

        $this->printOrder($admin, $order)->assertOk()->assertJsonPath('status', 'preparing')->assertJsonPath('brief', true);
        $line = DB::table('order_lines')->where('order_id', $order->id)->first();
        $page = json_decode($line->print_files, true)[0];
        $this->assertSame([0, 20, 10], [$page['page'], $page['width_cm'], $page['height_cm']]);
        $this->assertStringContainsString('/v2/', $page['file']);
        Storage::disk('catalog_print_files')->assertExists([$page['file'], $page['preview'], "orders/$order->id/brief.pdf"]);
        // Once it is being printed the design does not move any more.
        $this->send($admin, $order, 'POST', '/changes', ['comment' => 'دیر'])->assertStatus(409);

        $this->as($buyer)->getJson(self::ACCOUNT."/orders/$order->id")->assertOk()->assertJsonPath('design.stage', 'approved')
            ->assertJsonPath('lines.0.previews.0.page', 0);
        $this->get(self::ACCOUNT."/orders/$order->id/lines/$line->id/preview/0")->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->assertTrue($buyer->notifications()->get()->contains(fn ($notice) => str_contains(json_encode($notice->data, JSON_UNESCAPED_UNICODE), 'تأییدشده')));
        $this->assertTrue($designer->notifications()->count() >= 2);
    }

    public function test_a_new_version_leaves_both_earlier_approvals_behind(): void
    {
        [$order, , $admin, $designer, $job] = $this->designing();
        $this->upload($designer, $job)->assertOk();

        // One tick is not enough, and the other one belongs to the same version.
        $this->approve($admin, $order, true, false)->assertOk();
        $this->assertSame('review', $this->job($admin, $order)['state']);
        $this->printOrder($admin, $order)->assertStatus(422);
        $this->approve($admin, $order)->assertOk();
        $old = $this->job($admin, $order)['versions'][0]['id'];

        $this->send($admin, $order, 'POST', '/changes', ['comment' => 'رنگ عوض شود'])->assertOk();
        $this->assertNull(DB::table('order_lines')->where('order_id', $order->id)->value('print_files'));
        $this->upload($designer, $job)->assertOk();
        $new = $this->job($admin, $order)['versions'];
        $this->assertSame([null, null, null, null], [$new[0]['client'], $new[0]['print'], $new[1]['client'], $new[1]['print']]);
        $this->printOrder($admin, $order)->assertStatus(422)->assertJsonValidationErrors('design');
        // An approval of the version that was replaced is refused.
        $this->send($admin, $order, 'POST', '/approvals', ['version' => $old, 'client' => true, 'print' => true])->assertStatus(409);
    }

    public function test_a_stale_page_and_a_repeated_send_are_refused(): void
    {
        [$order, , $admin, $designer, $job] = $this->designing();
        $stale = $this->job($admin, $order);
        $this->upload($designer, $job)->assertOk();
        $this->upload($designer, $job)->assertStatus(409)->assertJsonPath('code', 'job_changed');
        $this->assertSame(1, DB::table('design_job_versions')->count());
        $this->as($admin)->postJson(self::PANEL."/$order->id/jobs/$job/assign", ['revision' => $stale['revision'],
            'designer_id' => $this->designer('Other')->id, 'deadline' => now()->addDay()->toIso8601ZuluString(),
            'fee_toman' => 1, 'reason' => 'دیر'])->assertStatus(409)->assertJsonPath('code', 'order_changed');
    }

    public function test_the_studio_never_sees_how_to_reach_the_buyer(): void
    {
        [$order, , $admin, $designer, $job] = $this->designing();
        foreach (['09351234567', '۰۹۳۵ ۱۲۳ ۴۵۶۷', '+989121112233', 'آیدی sara_school'] as $leak) {
            $this->send($admin, $order, 'PUT', '', ['brief' => "هماهنگی: $leak", 'places' => [0]])->assertStatus(422)->assertJsonValidationErrors('brief');
        }
        $this->upload($designer, $job)->assertOk();
        $this->send($admin, $order, 'POST', '/changes', ['comment' => 'با 09351234567 تماس بگیر'])->assertStatus(422);

        $this->as($designer);
        $seen = $this->getJson(self::STUDIO.'/jobs')->assertOk()->content().$this->getJson(self::STUDIO."/jobs/$job")->assertOk()->content();
        foreach (['9351234567', '9121112233', 'sara', 'Sara', 'Customer', 'مدرسه ۱۲', 'messenger', 'تماس گرفته شد'] as $secret) {
            $this->assertStringNotContainsString($secret, $seen);
        }
        // Panel routes are not open to a designer at all.
        $this->getJson(self::PANEL."/$order->id")->assertForbidden();
    }

    public function test_only_the_referred_designer_opens_a_job_and_custom_art_cannot_be_published(): void
    {
        [$order, , $admin, $designer, $job] = $this->designing();
        $art = UploadedFile::fake()->image('print.png', 1800, 900);
        $this->as($designer)->post(self::STUDIO."/jobs/$job/versions", ['preview' => UploadedFile::fake()->image('p.png', 400, 200),
            'files' => [0 => $art]], ['Accept' => 'application/json'])->assertOk();
        $version = $this->job($admin, $order)['versions'][0]['id'];

        $other = $this->designer('Other');
        $this->as($other)->getJson(self::STUDIO."/jobs/$job")->assertNotFound();
        $this->postJson(self::STUDIO."/jobs/$job/accept")->assertNotFound();
        $this->get(self::STUDIO."/jobs/$job/versions/$version/preview")->assertNotFound();
        $this->getJson(self::STUDIO.'/jobs')->assertOk()->assertJsonCount(0, 'data');
        $this->as($designer)->get(self::STUDIO."/jobs/$job/versions/$version/0")->assertOk();

        // The same file is refused as a design of the designer's own, so it can never be offered for sale.
        DB::table('designer_terms_versions')->update(['effective_at' => now()->subDay()]);
        $terms = app(\Modules\Users\Support\DesignerTerms::class);
        $terms->accept($designer, $terms->current()->version);
        DB::table('designer_product_types')->insert(['product_type' => 'mug', 'min_width' => 100, 'min_height' => 100,
            'max_pixels' => 10000000, 'max_bytes' => 5000000, 'share_min_toman' => 0, 'share_max_toman' => 1000]);
        $policy = \Modules\Catalog\Models\DesignerProductType::findOrFail('mug');
        try {
            app(\Modules\Catalog\Services\DesignFiles::class)->upload($designer, $policy, $art, null);
            $this->fail('Custom art was accepted as a design.');
        } catch (\Illuminate\Validation\ValidationException $error) {
            $this->assertSame(['design.exclusive'], $error->errors()['file']);
        }
        $this->assertSame(0, DB::table('designs')->count());
    }

    public function test_answer_time_deadline_and_reassignment(): void
    {
        [$order] = $this->order();
        $admin = $this->admin();
        $first = $this->designer('First');
        $second = $this->designer('Second');
        $off = $this->designer('Off', false);
        $this->send($admin, $order, 'PUT', '', ['brief' => 'طرح', 'places' => [0]])->assertOk();
        $this->as($admin)->getJson(self::PANEL."/$order->id")->assertOk()->assertJsonCount(2, 'designers');
        $this->refer($admin, $order, $off)->assertStatus(422)->assertJsonValidationErrors('designer_id');

        // Nobody answered for a day: the job is back with the team, and a late "yes" is refused.
        $this->refer($admin, $order, $first)->assertOk();
        $job = $this->job($admin, $order)['id'];
        $this->travel(25)->hours();
        $this->as($first)->postJson(self::STUDIO."/jobs/$job/accept")->assertStatus(409);
        app(DesignJobs::class)->sweep();
        $back = $this->job($admin, $order);
        $this->assertSame(['coordination', 'expired'], [$back['state'], $back['assignments'][0]['status']]);
        $this->assertTrue($admin->notifications()->get()->isNotEmpty());

        // Nobody worked yet, so the next designer has an ordinary fee; a reason is asked for.
        $this->refer($admin, $order, $second)->assertStatus(422)->assertJsonValidationErrors('reason');
        $this->refer($admin, $order, $second, ['reason' => 'پاسخ نداد'])->assertOk();
        $this->assertSame(300000, $this->job($admin, $order)['assignments'][0]['fee']);
        $this->as($second)->postJson(self::STUDIO."/jobs/$job/accept")->assertOk();

        // A day before the deadline one reminder is sent.
        $this->travel(2)->days();
        $this->travel(1)->hours();
        app(DesignJobs::class)->sweep();
        app(DesignJobs::class)->sweep();
        $this->assertSame(1, $second->notifications()->get()->filter(fn ($notice) => str_contains(json_encode($notice->data, JSON_UNESCAPED_UNICODE), 'رو به پایان'))->count());

        // Work was accepted, so handing it on settles both fees outside the site (F-356).
        $this->refer($admin, $order, $first)->assertStatus(422)->assertJsonValidationErrors('reason');
        $this->refer($admin, $order, $first, ['reason' => 'مرخصی'])->assertOk();
        $moved = $this->job($admin, $order);
        $this->assertSame([true, null, 'reassigned'], [$moved['settled_outside'], $moved['assignments'][0]['fee'], $moved['assignments'][1]['status']]);
        $this->as($second)->getJson(self::STUDIO."/jobs/$job")->assertOk()->assertJsonPath('status', 'reassigned')->assertJsonMissingPath('brief');
        $this->upload($second, $job)->assertStatus(409);

        // A passed deadline brings it back too.
        $this->as($first)->postJson(self::STUDIO."/jobs/$job/accept")->assertOk();
        $this->travel(4)->days();
        app(DesignJobs::class)->sweep();
        $this->assertSame(['coordination', 'expired'], [$this->job($admin, $order)['state'], $this->job($admin, $order)['assignments'][0]['status']]);
    }

    public function test_a_file_too_small_for_its_place_is_refused(): void
    {
        [, , , $designer, $job] = $this->designing();
        // 20 cm needs 567 pixels for 72 PPI and 1181 for 150 PPI.
        $this->upload($designer, $job, 400, 200)->assertStatus(422)->assertJsonValidationErrors('files.0');
        $this->upload($designer, $job, 800, 400)->assertStatus(422)->assertJsonPath('code', 'low_quality');
        $this->assertSame([], Storage::disk('catalog_print_files')->allFiles('design-jobs'));
        $this->upload($designer, $job, 800, 400, ['accept_low' => 1])->assertOk();
    }

    public function test_only_the_general_manager_cancels_and_the_work_ends_with_the_order(): void
    {
        [$order, $buyer, $admin, $designer, $job] = $this->designing();
        $cancel = ['from' => 'paid', 'reason' => 'ناتوانی کامل در اجرا'];
        $this->as($admin)->postJson("/api/v1/admin/orders/$order->id/cancel", $cancel)->assertForbidden();
        $admin->assignRole('super-admin');
        $this->as($admin)->postJson("/api/v1/admin/orders/$order->id/cancel", $cancel)->assertOk()->assertJsonPath('status', 'refund_due');

        $this->as($designer)->getJson(self::STUDIO."/jobs/$job")->assertOk()->assertJsonPath('status', 'closed')->assertJsonMissingPath('brief');
        $this->upload($designer, $job)->assertStatus(409);
        $this->as($buyer)->getJson(self::ACCOUNT.'/private-products')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_one_impossible_part_leaves_the_rest_to_be_printed(): void
    {
        $buyer = $this->buyer();
        $this->as($buyer);
        $mug = $this->raw('mug');
        $shirt = $this->raw('shirt');
        $this->add($mug);
        $this->add($shirt);
        $order = $this->payCart();
        $admin = $this->admin();
        $jobs = $this->as($admin)->getJson(self::PANEL."/$order->id")->assertOk()->assertJsonCount(2, 'jobs')->json('jobs');
        $this->as($admin)->putJson(self::PANEL."/$order->id/contact", ['phone' => '09121112233', 'messenger' => 'bale', 'handle' => 'x1234'])->assertOk();
        $designer = $this->designer();
        $first = $jobs[0]['id'];
        $path = self::PANEL."/$order->id/jobs/$first";
        $this->putJson($path, ['revision' => 1, 'brief' => 'طرح', 'places' => [0]])->assertOk();
        $this->postJson("$path/assign", ['revision' => 2, 'designer_id' => $designer->id,
            'deadline' => now()->addDays(2)->toIso8601ZuluString(), 'fee_toman' => 100000])->assertOk();
        $this->as($designer)->postJson(self::STUDIO."/jobs/$first/accept")->assertOk();
        $this->upload($designer, $first)->assertOk();
        $done = $this->job($admin, $order);
        $this->approve($admin, $order)->assertOk();
        $this->printOrder($admin, $order)->assertStatus(422);

        $second = $jobs[1]['id'];
        $this->as($admin)->postJson(self::PANEL."/$order->id/jobs/$second/drop", ['revision' => 1, 'reason' => 'پارچه مناسب چاپ نیست'])->assertOk();
        $this->printOrder($admin, $order)->assertOk()->assertJsonPath('status', 'preparing')->assertJsonPath('brief', true);
        $this->assertNotNull($done);
        // Nothing is cancelled or refunded by itself.
        $this->assertSame(['preparing', null], [$order->refresh()->status, $order->refund_toman]);
    }

    public function test_the_approved_design_is_ordered_again_without_a_design_fee(): void
    {
        [$order, $buyer, $admin, $designer, $job] = $this->designing();
        $this->as($buyer)->getJson(self::ACCOUNT.'/private-products')->assertOk()->assertJsonCount(0, 'data');
        $this->upload($designer, $job)->assertOk();
        $this->approve($admin, $order)->assertOk();
        $this->printOrder($admin, $order)->assertOk();
        foreach ([['ship', 'preparing'], ['deliver', 'shipped']] as [$action, $from]) {
            $this->postJson("/api/v1/admin/orders/$order->id/actions", ['action' => $action, 'from' => $from, 'tracking' => 'T1'])->assertOk();
        }

        $variant = DB::table('order_lines')->where('order_id', $order->id)->value('variant_id');
        $this->as($buyer)->getJson(self::ACCOUNT.'/private-products')->assertOk()->assertJsonPath('data.0.id', $job)
            ->assertJsonPath('data.0.variants.0.id', $variant);
        $this->postJson(self::ACCOUNT."/orders/$order->id/reorder")->assertOk()->assertJsonPath('added', 1);
        $this->postJson(self::ACCOUNT."/private-products/$job/cart", ['variant_id' => $variant])->assertOk();
        // The English address answers in English.
        $pack = $this->getJson('/api/en/v1/account/design-requests')->assertOk()->json('data.0.packs.0');
        $this->assertSame('Design pack', $pack);
        // Today's goods and print tariff, no design: 250,000 and 40,000 a piece.
        $this->getJson(self::CART)->assertOk()->assertJsonCount(1, 'lines')->assertJsonPath('lines.0.kind', 'private')
            ->assertJsonPath('lines.0.quantity', 2)->assertJsonPath('lines.0.unit', 290000)
            ->assertJsonPath('summary.packs', 0)->assertJsonPath('summary.payable', 580000);
        $again = $this->payCart();
        $this->assertSame([630000, null], [$again->total_toman, $again->design_stage]);
        $this->printOrder($admin, $again)->assertOk()->assertJsonPath('brief', true);
        $files = json_decode(DB::table('order_lines')->where('order_id', $again->id)->value('print_files'), true);
        Storage::disk('catalog_print_files')->assertExists($files[0]['file']);
        $this->assertSame(1, DB::table('design_jobs')->count());

        // Another buyer has no way to it.
        $stranger = $this->buyer();
        $this->as($stranger)->getJson(self::ACCOUNT.'/private-products')->assertOk()->assertJsonCount(0, 'data');
        $this->postJson(self::ACCOUNT."/private-products/$job/cart", ['variant_id' => $variant])->assertNotFound();
    }

    /** F-298 and F-316: missing contact details wait for the buyer; a design made for them can be renamed. */
    public function test_the_buyer_completes_contact_details_and_renames_the_private_design(): void
    {
        $buyer = $this->buyer();
        $raw = $this->raw();
        $this->as($buyer);
        $this->add($raw);
        $order = $this->payCart();
        $waiting = $this->getJson(self::ACCOUNT.'/waiting')->assertOk()->json('data');
        $this->assertContains(['kind' => 'contact', 'order' => $order->id], $waiting);
        $this->postJson(self::ACCOUNT."/orders/$order->id/design-contact",
            ['phone' => '09351234567', 'messenger' => 'bale', 'handle' => '@sara_school'])->assertOk();
        // Coordination needs nothing from the buyer on the site.
        $this->assertNotContains('contact', array_column($this->getJson(self::ACCOUNT.'/waiting')->json('data'), 'kind'));

        $admin = $this->admin();
        $designer = $this->designer();
        $this->send($admin, $order, 'PUT', '', ['contact_result' => 'ok', 'brief' => 'mugs', 'places' => [0]])->assertOk();
        $this->refer($admin, $order, $designer)->assertOk();
        $job = $this->job($admin, $order)['id'];
        $this->as($buyer)->patchJson(self::ACCOUNT."/private-products/$job", ['name' => 'too early'])->assertNotFound();
        $this->as($designer)->postJson(self::STUDIO."/jobs/$job/accept")->assertOk();
        $this->upload($designer, $job)->assertOk();
        $this->approve($admin, $order)->assertOk();

        $this->as($this->buyer())->patchJson(self::ACCOUNT."/private-products/$job", ['name' => 'mine now'])->assertNotFound();
        $this->as($buyer)->patchJson(self::ACCOUNT."/private-products/$job", ['name' => ' Class mug '])->assertOk()
            ->assertJsonPath('name', 'Class mug');
        $this->getJson(self::ACCOUNT.'/private-products')->assertOk()->assertJsonPath('data.0.name', 'Class mug');
        $this->patchJson(self::ACCOUNT."/private-products/$job", ['name' => ' '])->assertUnprocessable();
        // Sending the same press twice adds one piece.
        $variant = $raw['variant'];
        $press = (string) Str::uuid();
        foreach ([1, 2] as $ignored) {
            $this->postJson(self::ACCOUNT."/private-products/$job/cart", ['variant_id' => $variant, 'request_id' => $press])->assertOk();
        }
        $this->getJson(self::CART)->assertOk()->assertJsonPath('count', 1);
    }

    public function test_the_team_writes_a_manual_order_with_a_pack(): void
    {
        $raw = $this->raw('school-mug');
        DB::table('design_pack_settings')->where('id', 1)->update(['rush_toman' => 150000]);
        $buyer = $this->buyer();
        $buyer->marketplaceAddresses()->create(['province_id' => 1, 'city_id' => 1, 'is_default' => true,
            'details' => ['address_line' => 'خیابان مدرسه ۱۲', 'recipient_is_other' => false]]);
        $method = DB::table('shipping_methods')->insertGetId(['kind' => 'post', 'name_fa' => 'پست', 'name_en' => 'Post',
            'cost' => 50000, 'days_min' => 1, 'days_max' => 3]);
        $admin = $this->admin('panel.orders.create', 'panel.orders.view');
        $api = '/api/v1/admin/orders/manual';
        $this->as($admin)->getJson("$api/packs?q=school")->assertOk()->assertJsonPath('data.0.packs.0.price', 500000);

        $body = ['customer_id' => $buyer->id, 'address_id' => $buyer->marketplaceAddresses()->first()->id, 'method_id' => $method,
            'lines' => [['variant_id' => $raw['variant'], 'pack_id' => $raw['pack'], 'urgent' => true, 'quantity' => 20]]];
        $this->postJson("$api/review", $body)->assertOk()->assertJsonPath('goods', 4000000)->assertJsonPath('packs', 500000)
            ->assertJsonPath('urgent', 150000)->assertJsonPath('payable', 4700000)->assertJsonPath('problem', null);
        $made = $this->postJson($api, $body + ['key' => (string) Str::uuid(), 'expected' => 4700000])->assertOk()->json();

        $order = Order::findOrFail($made['id']);
        $token = basename(rtrim($made['url'], '/'));
        $this->app['auth']->forgetGuards();
        $this->getJson("/api/v1/pay/$token")->assertOk()->assertJsonPath('packs.0.price', 500000)->assertJsonPath('packs.0.urgent_fee', 150000);
        $url = $this->postJson("/api/v1/pay/$token")->assertOk()->json('url');
        $back = $this->post('/api/v1/payments/test-gateway/'.basename($url), ['outcome' => 'paid'])->assertRedirect()->headers->get('Location');
        $this->get($back)->assertRedirect();

        $order->refresh();
        $this->assertSame(['paid', 'contact', true, 4700000], [$order->status, $order->design_stage, (bool) $order->urgent, $order->total_toman]);
        $this->as($this->admin())->getJson(self::PANEL."/$order->id")->assertOk()->assertJsonCount(1, 'jobs');
    }

    private function money(User $designer): array
    {
        return array_intersect_key(\Modules\Users\Services\Money\Ledger::balances($designer->id),
            array_flip(['pending', 'available', 'paid', 'owed']));
    }

    /** F-356 and F-357: the fee waits from the referral and is free only while a version is finally approved. */
    public function test_the_fee_is_free_only_while_the_version_stays_approved(): void
    {
        [$order, , $admin, $designer, $job] = $this->designing();
        $this->assertEquals(['pending' => 300000, 'available' => 0, 'paid' => 0, 'owed' => 0], $this->money($designer));
        $this->upload($designer, $job)->assertOk();
        $this->approve($admin, $order, true, false)->assertOk();
        $this->assertSame(300000, $this->money($designer)['pending']);
        $this->approve($admin, $order)->assertOk();
        $this->assertEquals(['pending' => 0, 'available' => 300000, 'paid' => 0, 'owed' => 0], $this->money($designer));

        // Withdrawn and paid, then the approval is taken back: nothing is paid for twice.
        DB::table('seller_requests')->insert(['user_id' => $designer->id, 'submitted_at' => now(), 'created_at' => now(), 'updated_at' => now(),
            'payload' => \Illuminate\Support\Facades\Crypt::encryptString(json_encode(['iban' => 'IR062960000000100324200001', 'card' => '6037991234567893', 'holder' => 'N']))]);
        $values = json_decode(DB::table('marketplace_settings')->where('id', 1)->value('values'), true);
        DB::table('marketplace_settings')->where('id', 1)->update(['values' => json_encode(['minimum_payout' => 1000] + $values)]);
        $id = $this->as($designer)->postJson(self::STUDIO.'/earnings/payouts', ['amount' => 300000])->assertCreated()->json('id');
        $finance = $this->admin('panel.settlements.view', 'panel.settlements.approve');
        $this->as($finance)->postJson("/api/v1/admin/settlements/payouts/$id/start")->assertOk();
        $this->postJson("/api/v1/admin/settlements/payouts/$id/paid", ['date' => now()->toDateString(), 'tracking' => '1'])->assertOk();
        $this->send($admin, $order, 'POST', '/changes', ['comment' => 'رنگ عوض شود'])->assertOk();
        $this->assertEquals(['pending' => 300000, 'available' => 0, 'paid' => 300000, 'owed' => 300000], $this->money($designer));
        $this->upload($designer, $job)->assertOk();
        $this->approve($admin, $order)->assertOk();
        $this->assertEquals(['pending' => 0, 'available' => 0, 'paid' => 300000, 'owed' => 0], $this->money($designer));
    }

    /** Once another designer takes over work already started, the site counts no fee for either (F-356). */
    public function test_a_handed_over_job_leaves_no_fee_on_the_site(): void
    {
        [$order, , $admin, $designer] = $this->designing();
        $other = $this->designer('Other');
        $this->send($admin, $order, 'POST', '/assign', ['designer_id' => $other->id,
            'deadline' => now()->addDays(2)->toIso8601ZuluString(), 'reason' => 'بیماری'])->assertOk();
        foreach ([$designer, $other] as $user) {
            $this->assertEquals(['pending' => 0, 'available' => 0, 'paid' => 0, 'owed' => 0], $this->money($user));
        }
    }

    public function test_an_unanswered_referral_and_a_cancelled_order_return_the_waiting_fee(): void
    {
        [$order] = $this->order();
        $admin = $this->admin();
        $designer = $this->designer();
        $this->send($admin, $order, 'PUT', '', ['contact_result' => 'x', 'brief' => 'y', 'places' => [0]])->assertOk();
        $this->refer($admin, $order, $designer)->assertOk();
        $this->assertSame(300000, $this->money($designer)['pending']);
        $this->travel(2)->days();
        app(DesignJobs::class)->sweep();
        $this->assertSame(0, $this->money($designer)['pending']);

        $this->refer($admin, $order, $designer)->assertOk();
        $this->assertSame(300000, $this->money($designer)['pending']);
        $boss = $this->admin('panel.orders.view', 'panel.orders.update', 'panel.orders.approve');
        $boss->assignRole(\Modules\Auth\Support\PermissionCatalog::SUPER_ADMIN_ROLE);
        $this->as($boss)->postJson("/api/v1/admin/orders/$order->id/cancel",
            ['from' => 'paid', 'reason' => 'لغو', 'restock' => true])->assertOk();
        $this->assertEquals(['pending' => 0, 'available' => 0, 'paid' => 0, 'owed' => 0], $this->money($designer));
    }
}
