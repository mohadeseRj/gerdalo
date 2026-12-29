<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\Design;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\CartOwner;
use Modules\Catalog\Services\DiscountCodes;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

final class DiscountCodeTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const CHECKOUT = '/api/v1/cart/checkout';

    private const PANEL = '/api/v1/admin/discount-codes';

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        // Tuesday 29 December 2026, 12:00 in Tehran.
        $this->travelTo(Carbon::parse('2026-12-29 08:30:00'));
        $this->user = User::create(['first_name' => 'Buyer', 'last_name' => 'Fixture', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        $this->user->forceFill(['national_id' => '0012345679', 'birth_date' => '1990-01-01', 'gender' => 'female'])->save();
        $this->actingAs($this->user, 'api');
    }

    /** One ready product in the cart: a goods base plus one print area. */
    private function cart(int $price = 100000, int $print = 0, int $discount = 0, int $design = 0): int
    {
        $category = Category::firstOrCreate(['slug' => 'mugs'], ['name' => 'mugs', 'is_active' => true]);
        $slug = 'p'.Str::random(6);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => $slug, 'slug' => "$slug-model"]);
        $model->forceFill(['price_ready' => true, 'price_revision' => 1,
            'raw_settings' => ['area_details' => [['fee_toman' => $print]]]])->save();
        DB::table('catalog_price_versions')->insert(['model_id' => $model->id, 'revision' => 1, 'editor' => 'test',
            'created_at' => now(), 'rates' => json_encode([
                'production' => [['from' => 1, 'amount' => $price]],
                'design' => $design ? [['from' => 1, 'amount' => $design]] : [], 'platform' => [['from' => 1, 'amount' => 0]],
                'packaging' => [['from' => 1, 'amount' => 0]], 'rate' => 0, 'factor' => 100, 'include_print' => false, 'additions' => [],
            ])]);
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => $slug,
            'price_toman' => $price, 'stock' => 10, 'is_active' => true, 'selection_enabled' => true]);
        $product = DB::table('products')->insertGetId(['product_model_id' => $model->id, 'name' => $slug, 'title' => $slug,
            'slug' => $slug, 'description' => 'd', 'status' => 'published', 'is_visible' => true, 'published_at' => now()->subDay(),
            'discount_percent' => $discount]);
        $this->publishProductFixture($product);
        if ($design) $this->artwork($product);
        // The product discount lowers goods and printing; the design share is added back in full.
        $unit = (int) round(($price + $print) * (100 - $discount) / 100 + $design * (100 - $discount) / 100);
        DB::table('catalog_price_cards')->insert(['product_id' => $product, 'variant_id' => $variant, 'unit' => $price + $print + $design]);
        $this->postJson('/api/v1/cart', ['product_id' => $product, 'variant_id' => $variant, 'expected' => $unit])->assertOk();

        return $category->id;
    }

    /** Gives a ready product an approved design of an approved designer. */
    private function artwork(int $product): void
    {
        $designer = User::create(['first_name' => 'D', 'last_name' => 'E', 'type' => 'customer', 'is_active' => true,
            'email' => Str::uuid().'@example.test', 'password' => bcrypt('x')]);
        $designer->forceFill(['designer_status' => 'approved'])->save();
        DB::table('designer_product_types')->insert(['product_type' => 'mug', 'min_width' => 10, 'min_height' => 10,
            'max_pixels' => 1000000, 'max_bytes' => 500000, 'share_min_toman' => 0, 'share_max_toman' => 100000]);
        $version = Design::create(['designer_id' => $designer->id, 'product_type' => 'mug'])->versions()->create([
            'version' => 1, 'original_name' => 'a.webp', 'mime_type' => 'image/webp', 'width' => 60, 'height' => 60,
            'size_bytes' => 10, 'sha256' => str_repeat('a', 64), 'original_path' => 'original/a.webp',
            'preview_path' => 'preview/a.webp', 'created_at' => now(),
        ]);
        DB::table('products')->where('id', $product)->update(['designer_id' => $designer->id,
            'design_version_id' => $version->id, 'design_factor' => 100]);
    }

    private function ready(int $free = 0): void
    {
        $this->user->marketplaceAddresses()->create(['province_id' => 1, 'city_id' => 1, 'is_default' => true,
            'details' => ['address_line' => 'خیابان آزمایشی ۱۲', 'recipient_is_other' => false]]);
        DB::table('shipping_methods')->insert(['kind' => 'post', 'name_fa' => 'پست', 'name_en' => 'Post',
            'cost' => 50000, 'free_from' => $free ?: null, 'days_min' => 1, 'days_max' => 3]);
        $this->postJson('/api/v1/cart/reserve')->assertOk();
    }

    private function admin(): User
    {
        return User::firstOrCreate(['email' => 'codes@example.test'], ['first_name' => 'A', 'last_name' => 'B', 'type' => 'admin',
            'user_type' => 'Admin', 'is_active' => true, 'password' => bcrypt('x')]);
    }

    private function code(array $values = []): int
    {
        return DB::table('discount_codes')->insertGetId($values + [
            'code' => 'OFF'.Str::upper(Str::random(5)), 'type' => 'percent', 'value' => 10,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(), 'parts' => '["raw"]', 'actor_id' => $this->admin()->id,
        ]);
    }

    private function apply(int $id)
    {
        return $this->putJson(self::CHECKOUT.'/code', ['code' => strtolower(DB::table('discount_codes')->where('id', $id)->value('code'))]);
    }

    private function order(): int
    {
        return DB::table('orders')->insertGetId(['user_id' => $this->user->id, 'total_toman' => 1]);
    }

    public function test_a_code_follows_the_product_discount_and_only_takes_the_chosen_parts(): void
    {
        $this->cart(100000, 30000, 50);
        $this->ready();
        // Goods 65,000: half of the 100,000 base and of the 30,000 print.
        $this->apply($this->code())->assertOk()->assertJsonPath('code.discount', 5000)
            ->assertJsonPath('shipping.goods', 65000)->assertJsonPath('product_discount', 65000)->assertJsonPath('payable', 110000);
        $this->apply($this->code(['parts' => '["print"]']))->assertJsonPath('code.discount', 1500);
        $this->apply($this->code(['parts' => '["raw","print","design"]', 'value' => 100]))->assertJsonPath('code.discount', 65000);
        // A fixed amount never passes the allowed parts.
        $this->apply($this->code(['type' => 'amount', 'value' => 900000]))->assertJsonPath('code.discount', 50000);
        $this->apply($this->code(['parts' => '["design"]']))->assertStatus(422)->assertJsonPath('code', 'code_goods');

        $this->deleteJson(self::CHECKOUT.'/code')->assertOk()->assertJsonPath('code', null)->assertJsonPath('payable', 115000);
    }

    public function test_the_design_part_keeps_its_own_share(): void
    {
        $codes = new DiscountCodes;
        $basis = [['category' => 1, 'raw' => '100000', 'print' => '0', 'design' => '50000', 'total' => 180000]];
        $row = DB::table('discount_codes')->find($this->code(['parts' => '["design"]']));
        $this->assertSame(5000, $codes->amount($row, $basis));
    }

    public function test_shipping_and_the_free_shipping_basis_ignore_the_code(): void
    {
        $this->cart(1100000);
        $this->ready(1000000);
        $this->apply($this->code(['type' => 'amount', 'value' => 200000]))->assertOk()
            ->assertJsonPath('shipping.shipping', 0)->assertJsonPath('code.discount', 200000)->assertJsonPath('payable', 900000);

        DB::table('shipping_methods')->update(['free_from' => 2000000]);
        $this->getJson(self::CHECKOUT)->assertJsonPath('shipping.shipping', 50000)->assertJsonPath('payable', 950000);
    }

    /** The cart line carries a designer's artwork: 40,000 net per piece, half price on the goods and printing. */
    public function test_a_code_on_a_design_line_leaves_shipping_and_the_designer_net_alone(): void
    {
        $this->cart(100000, 30000, 50, design: 40000);
        $line = $this->getJson('/api/v1/cart')->json('lines.0.id');
        $this->putJson("/api/v1/cart/$line", ['quantity' => 2])->assertOk();
        // Goods: 2 x (170,000 / 2) = 170,000, above the free-shipping threshold of 150,000.
        $this->ready(150000);
        $owner = CartOwner::user($this->user->id);
        $net = fn () => array_column(app(Cart::class)->show($owner, 'fa', true)['basis'], 'design');
        $this->assertSame(['80000'], $net());

        $before = $this->getJson(self::CHECKOUT)->assertOk()->assertJsonPath('shipping.goods', 170000)
            ->assertJsonPath('shipping.shipping', 0)->json('shipping');
        $all = $this->code(['parts' => '["raw","print","design"]', 'value' => 50]);
        // Half of 100,000 goods and printing after the product discount, plus half of the 80,000 design share.
        $this->apply($all)->assertOk()->assertJsonPath('code.discount', 105000)->assertJsonPath('payable', 65000);
        // The payable amount is now far below the threshold; shipping and its basis do not move.
        $after = $this->getJson(self::CHECKOUT)->json('shipping');
        foreach (['goods', 'shipping', 'total', 'methods'] as $key) $this->assertSame($before[$key], $after[$key], $key);
        $this->assertSame(['80000'], $net());

        // Below the threshold the cost stays the full 50,000, with or without the code.
        DB::table('shipping_methods')->update(['free_from' => 500000]);
        $this->getJson(self::CHECKOUT)->assertJsonPath('shipping.shipping', 50000)->assertJsonPath('payable', 115000);
        $this->deleteJson(self::CHECKOUT.'/code')->assertJsonPath('shipping.shipping', 50000)->assertJsonPath('payable', 220000);
        $this->assertSame(['80000'], $net());
    }

    public function test_each_refusal_has_its_own_reason(): void
    {
        $category = $this->cart();
        $this->ready();
        $refused = fn (int $id, string $reason) => $this->apply($id)->assertStatus(422)->assertJsonPath('code', $reason);

        $this->putJson(self::CHECKOUT.'/code', ['code' => 'NOPE'])->assertStatus(422)->assertJsonPath('code', 'code_invalid');
        $refused($this->code(['is_active' => false]), 'code_invalid');
        $refused($this->code(['starts_at' => now()->addHour()]), 'code_time');
        $refused($this->code(['ends_at' => now()->subMinute()]), 'code_time');
        $refused($this->code(['max_amount' => 9999]), 'code_capacity');
        $other = Category::create(['slug' => 'bags', 'name' => 'bags', 'is_active' => true]);
        $refused($this->code(['categories' => json_encode([$other->id])]), 'code_goods');
        // A parent category covers the goods below it.
        DB::table('catalog_categories')->where('id', $category)->update(['parent_id' => $other->id]);
        $this->apply($this->code(['categories' => json_encode([$other->id])]))->assertOk()->assertJsonPath('code.discount', 10000);
    }

    public function test_a_changed_code_is_checked_again(): void
    {
        $this->cart();
        $this->ready();
        $id = $this->code();
        $this->apply($id)->assertOk();
        DB::table('discount_codes')->where('id', $id)->update(['is_active' => false]);
        $this->getJson(self::CHECKOUT)->assertOk()->assertJsonPath('code.problem', 'code_invalid')
            ->assertJsonPath('code.discount', 0)->assertJsonPath('payable', 150000);
    }

    public function test_the_last_place_is_taken_once_and_used_only_after_payment(): void
    {
        $this->cart();
        $this->ready();
        $id = $this->code(['max_uses' => 1]);
        $codes = new DiscountCodes;
        $basis = [['category' => null, 'raw' => '100000', 'print' => '0', 'design' => '0', 'total' => 100000]];
        $first = $this->order();
        $this->assertSame(10000, $codes->hold($first, $id, $basis));
        try {
            $codes->hold($this->order(), $id, $basis);
            $this->fail('The last place was taken twice.');
        } catch (CartError $error) {
            $this->assertSame('code_capacity', $error->reason);
        }
        $this->apply($id)->assertStatus(422)->assertJsonPath('code', 'code_capacity');

        $codes->release($first);
        $codes->release($first);
        $this->assertDatabaseHas('discount_codes', ['id' => $id, 'taken_count' => 0, 'taken_amount' => 0]);
        $this->apply($id)->assertOk();
        $second = $this->order();
        $codes->hold($second, $id, $basis);
        $codes->consume($second);
        $codes->release($second);
        $this->assertDatabaseHas('discount_code_uses', ['order_id' => $second, 'amount_toman' => 10000]);
    }

    public function test_the_panel_saves_codes_and_keeps_used_ones(): void
    {
        $this->getJson(self::PANEL)->assertForbidden();
        $admin = $this->admin();
        $this->actingAs($admin, 'api');
        $this->getJson(self::PANEL)->assertForbidden();
        $admin->givePermissionTo('catalog.products.update');

        $data = ['code' => ' yalda-۲۰ ', 'type' => 'percent', 'value' => '۲۰', 'starts_at' => '2026-12-28T00:00:00Z',
            'ends_at' => '2027-01-10T00:00:00Z', 'max_uses' => null, 'max_amount' => null, 'categories' => null,
            'parts' => ['raw'], 'is_active' => true];
        $saved = $this->postJson(self::PANEL, $data)->assertCreated()->assertJsonPath('code', 'YALDA-20')->json();
        $this->postJson(self::PANEL, $data)->assertUnprocessable();
        $this->postJson(self::PANEL, ['value' => 101, 'code' => 'X'] + $data)->assertUnprocessable();
        $generated = $this->postJson(self::PANEL, ['code' => ''] + $data)->assertCreated()->json();
        $this->assertSame(8, strlen($generated['code']));
        $this->deleteJson(self::PANEL."/{$generated['id']}")->assertNoContent();

        $url = self::PANEL."/{$saved['id']}";
        $this->putJson($url, ['value' => 30, 'version' => 1] + $data)->assertOk()->assertJsonPath('version', 2);
        $this->putJson($url, ['version' => 1] + $data)->assertStatus(409);

        DB::table('discount_code_uses')->insert(['code_id' => $saved['id'], 'order_id' => $this->order(), 'amount_toman' => 7000, 'consumed_at' => now()]);
        $this->deleteJson($url)->assertUnprocessable();
        $this->putJson($url, ['code' => 'OTHER', 'version' => 2] + $data)->assertUnprocessable();
        $this->putJson($url, ['is_active' => false, 'version' => 2] + $data)->assertOk()
            ->assertJsonPath('uses', 1)->assertJsonPath('discounted', 7000)->assertJsonPath('deletable', false);
    }
}
