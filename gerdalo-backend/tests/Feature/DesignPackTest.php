<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Tests\TestCase;

/** Step 25: a raw product and a design pack bought with one payment (F-272 to F-285, F-315, F-401). */
final class DesignPackTest extends TestCase
{
    use RefreshDatabase;

    private const CART = '/api/v1/cart';

    private const PACKS = '/api/v1/admin/design-packs';

    private const GUEST = ['X-Cart-Key' => 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'];

    protected function setUp(): void
    {
        parent::setUp();
        // Tuesday 29 December 2026, 12:00 in Tehran.
        $this->travelTo(Carbon::parse('2026-12-29 08:30:00'));
    }

    private function buyer(): User
    {
        $user = User::create(['first_name' => 'Buyer', 'last_name' => 'Fixture', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        $user->forceFill(['national_id' => '0012345679', 'birth_date' => '1990-01-01', 'gender' => 'female',
            'phone' => '0912'.random_int(1000000, 9999999)])->save();

        return $user;
    }

    private function signIn(?User $user = null): User
    {
        $user ??= $this->buyer();
        $this->actingAs($user, 'api');

        return $user;
    }

    /**
     * A published raw product with a paid print area: 250,000 alone, 200,000 from twenty pieces.
     *
     * @return array{model: int, category: int, variants: list<int>}
     */
    private function raw(string $slug = 'mug', int $colors = 1): array
    {
        $category = Category::firstOrCreate(['slug' => "$slug-category"], ['name' => "$slug-category", 'is_active' => true]);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => $slug, 'slug' => $slug]);
        $model->forceFill(['raw_status' => 'published', 'price_ready' => true, 'price_revision' => 1,
            'raw_settings' => ['area_details' => [['side' => 'front', 'fee_toman' => 40000]]]])->save();
        DB::table('catalog_price_versions')->insert(['model_id' => $model->id, 'revision' => 1, 'editor' => 'test',
            'created_at' => now(), 'rates' => json_encode([
                'production' => [['from' => 1, 'amount' => 250000], ['from' => 20, 'amount' => 200000]], 'design' => [],
                'platform' => [['from' => 1, 'amount' => 0]], 'packaging' => [['from' => 1, 'amount' => 0]],
                'rate' => 0, 'factor' => 100, 'include_print' => false, 'additions' => [],
            ])]);
        $variants = [];
        foreach (range(1, $colors) as $index) {
            $variants[] = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => "$slug-$index",
                'price_toman' => 250000, 'stock' => 100, 'is_active' => true, 'selection_enabled' => true, 'color' => "color$index"]);
        }

        return ['model' => $model->id, 'category' => $category->id, 'variants' => $variants];
    }

    private function pack(array $raw, int $price = 500000, array $values = []): int
    {
        return DB::table('design_packs')->insertGetId($values + [
            'name_fa' => 'پک طراحی', 'name_en' => 'Design pack', 'price_toman' => $price,
            'categories' => json_encode([$raw['category']]), 'models' => '[]', 'is_active' => true,
        ]);
    }

    private function rush(?int $amount = 150000): void
    {
        DB::table('design_pack_settings')->where('id', 1)->update(['rush_toman' => $amount]);
    }

    private function add(int $variant, int $pack, int $quantity = 1, bool $urgent = false, array $extra = [], array $headers = [])
    {
        $rush = $urgent ? (int) DB::table('design_pack_settings')->value('rush_toman') : 0;

        return $this->postJson(self::CART.'/packs', $extra + [
            'variant_id' => $variant, 'pack_id' => $pack, 'urgent' => $urgent, 'quantity' => $quantity, 'expected' => 250000,
            'expected_pack' => (int) DB::table('design_packs')->where('id', $pack)->value('price_toman') + $rush,
        ], $headers);
    }

    /** Reserves and finishes the shipping page of the signed-in buyer. */
    private function ship(): void
    {
        $user = auth('api')->user();
        if (!$user->marketplaceAddresses()->exists()) {
            $user->marketplaceAddresses()->create(['province_id' => 1, 'city_id' => 1, 'is_default' => true,
                'details' => ['address_line' => 'خیابان آزمایشی ۱۲', 'recipient_is_other' => false]]);
        }
        $method = DB::table('shipping_methods')->value('id') ?? DB::table('shipping_methods')->insertGetId([
            'kind' => 'post', 'name_fa' => 'پست', 'name_en' => 'Post', 'cost' => 50000, 'days_min' => 1, 'days_max' => 3,
        ]);
        $this->postJson(self::CART.'/reserve')->assertOk();
        $this->putJson(self::CART.'/shipping', ['method_id' => $method])->assertOk();
    }

    private function review(): array
    {
        return $this->getJson(self::CART.'/checkout')->assertOk()->json();
    }

    private function pay(): string
    {
        return $this->postJson(self::CART.'/checkout/pay', ['quote' => $this->review()['quote']])->assertOk()->json('url');
    }

    /** A paid order with one mug and its pack. */
    private function paid(bool $urgent = false): Order
    {
        $raw = $this->raw('mug'.Str::lower(Str::random(4)));
        if ($urgent) $this->rush();
        $this->add($raw['variants'][0], $this->pack($raw), 1, $urgent)->assertOk();
        $this->ship();
        $url = $this->pay();
        $token = basename($url);
        $back = $this->post("/api/v1/payments/test-gateway/$token", ['outcome' => 'paid'])->assertRedirect()->headers->get('Location');
        $this->get($back)->assertRedirect();

        return Order::latest('id')->firstOrFail();
    }

    private function admin(string ...$permissions): User
    {
        $admin = User::create(['first_name' => 'Panel', 'last_name' => 'Worker', 'type' => 'admin', 'user_type' => 'Admin',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('x')]);
        if ($permissions) $admin->givePermissionTo($permissions);

        return $admin;
    }

    /** F-280: twenty mugs at 200,000 and one pack of 500,000 are 4,500,000, printing included. */
    public function test_twenty_mugs_with_one_pack_cost_four_and_a_half_million(): void
    {
        $this->signIn();
        $raw = $this->raw();
        $pack = $this->pack($raw);

        $this->getJson('/api/v1/design-packs?variant_id='.$raw['variants'][0].'&quantity=20')->assertOk()
            ->assertJsonPath('single', 250000)->assertJsonPath('unit', 200000)->assertJsonPath('total', 4000000)
            ->assertJsonPath('packs.0.price', 500000)->assertJsonPath('rush', null);
        $this->add($raw['variants'][0], $pack, 20)->assertOk()->assertJsonPath('lines.0.kind', 'pack')
            ->assertJsonPath('lines.0.unit', 200000)->assertJsonPath('summary.total', 4000000)
            ->assertJsonPath('summary.packs', 500000)->assertJsonPath('summary.payable', 4500000);
        $this->ship();
        $review = $this->review();
        $this->assertSame(4550000, $review['payable']);
        $this->assertSame(500000, $review['packs'][0]['price']);
        $this->pay();

        $order = Order::firstOrFail();
        $this->assertSame([4550000, false], [$order->total_toman, (bool) $order->urgent]);
        $this->assertSame([4000000, 500000, 0, 50000], [$order->amounts['goods'], $order->amounts['packs'],
            $order->amounts['urgent'], $order->amounts['shipping']]);
        // Nothing of the design step exists before the money arrives.
        $this->assertNull($order->design_stage);
    }

    public function test_one_pack_per_model_and_the_rush_tariff_once(): void
    {
        $this->signIn();
        $mug = $this->raw('mug', 2);
        $shirt = $this->raw('shirt');
        $this->rush();
        $mugPack = $this->pack($mug);
        $shirtPack = $this->pack($shirt, 700000);

        $line = $this->add($mug['variants'][0], $mugPack, 2)->assertOk()->json('line');
        $this->add($mug['variants'][1], $mugPack, 1, true)->assertOk()->assertJsonCount(2, 'lines')->assertJsonCount(1, 'packs')
            ->assertJsonPath('summary.packs', 500000)->assertJsonPath('summary.urgent', 150000);
        // The same design on another product is another pack.
        $this->add($shirt['variants'][0], $shirtPack)->assertOk()->assertJsonCount(2, 'packs')
            ->assertJsonPath('summary.packs', 1200000)->assertJsonPath('summary.urgent', 150000);
        // Turning it off on one line turns it off for the pack they share.
        $this->putJson(self::CART."/$line/urgent", ['urgent' => false])->assertOk()->assertJsonPath('summary.urgent', 0)
            ->assertJsonPath('lines.0.price_changed', false);
    }

    public function test_without_an_active_allowed_pack_there_is_no_third_way(): void
    {
        $this->signIn();
        $mug = $this->raw();
        $other = $this->raw('shirt');
        $pack = $this->pack($other);
        $offers = '/api/v1/design-packs?variant_id='.$mug['variants'][0];

        $this->getJson($offers)->assertOk()->assertJsonCount(0, 'packs');
        $this->add($mug['variants'][0], $pack)->assertStatus(409)->assertJsonPath('code', 'pack');

        // Listing the product itself allows it, and a parent category does too.
        DB::table('design_packs')->where('id', $pack)->update(['models' => json_encode([$mug['model']])]);
        $this->getJson($offers)->assertJsonCount(1, 'packs');
        $parent = Category::create(['name' => 'root', 'slug' => 'root', 'is_active' => true]);
        DB::table('catalog_categories')->where('id', $mug['category'])->update(['parent_id' => $parent->id]);
        DB::table('design_packs')->where('id', $pack)->update(['models' => '[]', 'categories' => json_encode([$parent->id])]);
        $this->getJson($offers)->assertJsonCount(1, 'packs');

        $this->add($mug['variants'][0], $pack)->assertOk();
        DB::table('design_packs')->where('id', $pack)->update(['is_active' => false]);
        $this->getJson($offers)->assertJsonCount(0, 'packs');
        $this->getJson(self::CART)->assertOk()->assertJsonPath('lines.0.problem', 'pack')->assertJsonCount(0, 'packs')
            ->assertJsonPath('summary.payable', 0);
        $this->postJson(self::CART.'/reserve')->assertStatus(409);
    }

    public function test_a_guest_adds_a_pack_and_keeps_it_after_signing_in(): void
    {
        $mug = $this->raw();
        $pack = $this->pack($mug);
        $this->add($mug['variants'][0], $pack, 2, false, [], self::GUEST)->assertOk()->assertJsonPath('summary.packs', 500000);
        $this->signIn();
        $this->add($mug['variants'][0], $pack)->assertOk();
        $this->postJson(self::CART.'/merge', [], self::GUEST)->assertOk()->assertJsonCount(1, 'lines')
            ->assertJsonPath('count', 3)->assertJsonCount(1, 'packs');
    }

    public function test_prices_are_confirmed_again_and_codes_leave_packs_alone(): void
    {
        $this->signIn();
        $mug = $this->raw();
        $pack = $this->pack($mug);
        $this->rush();
        $this->add($mug['variants'][0], $pack, 1, false, ['expected_pack' => 1])->assertStatus(409)->assertJsonPath('code', 'price');
        $this->add($mug['variants'][0], $pack, 1, true)->assertOk();
        $this->ship();
        $admin = $this->admin();
        DB::table('discount_codes')->insert(['code' => 'ALL', 'type' => 'percent', 'value' => 100, 'actor_id' => $admin->id,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(), 'parts' => '["raw","print","design"]']);
        $this->putJson(self::CART.'/checkout/code', ['code' => 'ALL'])->assertOk()->assertJsonPath('code.discount', 250000)
            ->assertJsonPath('payable', 700000);
        $this->deleteJson(self::CART.'/checkout/code')->assertOk();
        $quote = $this->review()['quote'];

        DB::table('design_packs')->where('id', $pack)->update(['price_toman' => 600000]);
        $this->postJson(self::CART.'/checkout/pay', ['quote' => $quote])->assertStatus(409)->assertJsonPath('refused', 'changed')
            ->assertJsonPath('checkout.payable', 1050000);
        $this->assertDatabaseCount('orders', 0);
        $this->getJson(self::CART)->assertJsonPath('lines.0.price_changed', true);

        // A withdrawn tariff takes the hurry off and is announced too.
        $this->rush(null);
        $this->getJson(self::CART)->assertJsonPath('summary.urgent', 0)->assertJsonPath('summary.payable', 850000);
    }

    public function test_a_paid_pack_order_cannot_be_cancelled_and_waits_for_its_design(): void
    {
        $this->signIn();
        $order = $this->paid(true);
        $this->assertSame(['paid', 'contact', true], [$order->status, $order->design_stage, (bool) $order->urgent]);
        $api = "/api/fa/v1/account/orders/$order->id";

        $this->getJson($api)->assertOk()->assertJsonPath('cancel', null)->assertJsonPath('pack', true)
            ->assertJsonPath('design.stage', 'contact')->assertJsonPath('packs.0.urgent_fee', 150000);
        $this->postJson("$api/cancel", ['reason' => 'changed_mind', 'fee' => 0])->assertStatus(409)->assertJsonPath('code', 'pack');
        $this->getJson("/api/v1/cart/orders/$order->id")->assertOk()->assertJsonPath('pack', true)
            ->assertJsonPath('design.stage', 'contact');
        $this->getJson('/api/fa/v1/account/orders')->assertOk()->assertJsonPath('data.0.design_stage', 'contact');

        $worker = $this->admin('panel.orders.view', 'panel.orders.update', 'panel.orders.approve');
        $this->actingAs($worker, 'api');
        $panel = "/api/v1/admin/orders/$order->id";
        $this->postJson("$panel/actions", ['action' => 'start', 'from' => 'paid'])->assertOk();
        // Printing waits until a design is approved; the order stays in processing.
        $this->postJson("$panel/actions", ['action' => 'approve', 'from' => 'processing'])->assertStatus(422)
            ->assertJsonValidationErrors('design');
        $this->getJson($panel)->assertOk()->assertJsonPath('status', 'processing')->assertJsonPath('design.stage', 'contact')
            ->assertJsonPath('lines.0.kind', 'pack')->assertJsonPath('urgent', true);
        $this->getJson('/api/v1/admin/orders?type=pack&urgent=1')->assertOk()->assertJsonPath('total', 1);
        $this->getJson('/api/v1/admin/orders?type=plain')->assertOk()->assertJsonPath('total', 0);
    }

    public function test_the_contact_form_is_filled_once_and_never_touches_the_payment(): void
    {
        $buyer = $this->signIn();
        $order = $this->paid();
        $api = "/api/fa/v1/account/orders/$order->id/design-contact";
        $form = ['phone' => '۰۹۳۵۱۲۳۴۵۶۷', 'messenger' => 'bale', 'handle' => 'school_art'];
        $attempts = DB::table('payment_attempts')->count();

        $this->postJson($api, [])->assertStatus(422)->assertJsonValidationErrors(['phone', 'messenger', 'handle']);
        // Closing the form changes nothing.
        $this->assertSame(['paid', 'contact'], [$order->refresh()->status, $order->design_stage]);

        $this->postJson($api, $form)->assertOk()->assertJsonPath('design.stage', 'coordination')
            ->assertJsonPath('design.contact.phone', '09351234567');
        $this->postJson($api, $form)->assertOk();
        $this->postJson($api, ['handle' => 'someone_else'] + $form)->assertStatus(409)->assertJsonPath('code', 'already');
        $this->assertSame(1, DB::table('order_events')->where('type', 'design_contact')->count());
        $this->assertStringNotContainsString('school_art', DB::table('orders')->where('id', $order->id)->value('design_contact'));
        // The account's own number stays as it was, and no money moves.
        $this->assertSame($buyer->phone, $buyer->fresh()->phone);
        $this->assertSame([$attempts, 'paid'], [DB::table('payment_attempts')->count(), $order->refresh()->status]);

        $this->getJson('/api/fa/v1/account/design-requests')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $order->id)->assertJsonPath('data.0.design.stage', 'coordination')
            ->assertJsonPath('data.0.packs.0', 'پک طراحی');

        // Somebody else sees nothing of it.
        $this->signIn();
        $this->postJson($api, $form)->assertNotFound();
        $this->getJson('/api/fa/v1/account/design-requests')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_the_form_waits_for_the_payment_and_ends_with_the_order(): void
    {
        $this->signIn();
        $raw = $this->raw();
        $this->add($raw['variants'][0], $this->pack($raw))->assertOk();
        $this->ship();
        $this->pay();
        $order = Order::firstOrFail();
        $form = ['phone' => '09351234567', 'messenger' => 'telegram', 'handle' => 'x'];
        $this->postJson("/api/fa/v1/account/orders/$order->id/design-contact", $form)->assertNotFound();
        // Before paying, the order can still be given up.
        $this->getJson("/api/fa/v1/account/orders/$order->id")->assertJsonPath('cancel.paid', 0)->assertJsonPath('design', null);

        $order->forceFill(['status' => 'refund_due', 'design_stage' => 'contact'])->save();
        $this->postJson("/api/fa/v1/account/orders/$order->id/design-contact", $form)->assertStatus(409);
        $this->getJson("/api/fa/v1/account/orders/$order->id")->assertJsonPath('design.open', false);
    }

    public function test_a_changed_pack_leaves_paid_orders_alone_and_is_not_ordered_again(): void
    {
        $this->signIn();
        $order = $this->paid();
        DB::table('design_packs')->update(['price_toman' => 900000, 'name_fa' => 'نام تازه', 'is_active' => false]);

        $this->getJson("/api/fa/v1/account/orders/$order->id")->assertOk()->assertJsonPath('packs.0.price', 500000)
            ->assertJsonPath('packs.0.name', 'پک طراحی')->assertJsonPath('total', $order->total_toman);
        $order->forceFill(['status' => 'delivered'])->save();
        $this->postJson("/api/fa/v1/account/orders/$order->id/reorder")->assertOk()->assertJsonPath('added', 0)
            ->assertJsonPath('unavailable.0.reason', 'custom');
    }

    public function test_the_panel_keeps_packs_and_the_rush_tariff(): void
    {
        $raw = $this->raw();
        $pack = ['name_fa' => 'پک ساده', 'name_en' => 'Simple pack', 'price_toman' => '۵۰۰۰۰۰', 'categories' => [$raw['category']],
            'models' => [], 'position' => 1, 'is_active' => true];

        $this->actingAs($this->admin(), 'api');
        $this->getJson(self::PACKS)->assertForbidden();
        $this->postJson(self::PACKS, $pack)->assertForbidden();

        $this->actingAs($this->admin('catalog.products.update'), 'api');
        $this->postJson(self::PACKS, ['categories' => []] + $pack)->assertStatus(422)->assertJsonValidationErrors('categories');
        $saved = $this->postJson(self::PACKS, $pack)->assertSuccessful()->assertJsonPath('price_toman', 500000)->json();
        $this->putJson(self::PACKS."/{$saved['id']}", ['price_toman' => 600000, 'version' => 1] + $pack)->assertOk()
            ->assertJsonPath('version', 2);
        // A second tab with the old copy is refused.
        $this->putJson(self::PACKS."/{$saved['id']}", ['price_toman' => 1, 'version' => 1] + $pack)->assertStatus(409);

        $this->putJson(self::PACKS.'/rush', ['rush_toman' => '150000', 'version' => 1])->assertOk();
        $this->putJson(self::PACKS.'/rush', ['rush_toman' => 1, 'version' => 1])->assertStatus(409);
        $this->getJson(self::PACKS)->assertOk()->assertJsonPath('rush_toman', 150000)->assertJsonPath('packs.0.price_toman', 600000);
    }
}
