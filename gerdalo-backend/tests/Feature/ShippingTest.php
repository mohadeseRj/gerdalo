<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\Shipping;
use Modules\Users\Models\MarketplaceAddress;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

final class ShippingTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const API = '/api/v1/cart/shipping';

    private const ADDRESSES = '/api/fa/v1/account/addresses';

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        // Tuesday 29 December 2026, 12:00 in Tehran.
        $this->travelTo(Carbon::parse('2026-12-29 08:30:00'));
        $this->user = User::create(['first_name' => 'Buyer', 'last_name' => 'Fixture', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        $this->user->forceFill(['national_id' => '0012345679', 'birth_date' => '1990-01-01', 'gender' => 'female',
            'phone' => '09120000000'])->save();
        $this->actingAs($this->user, 'api');
    }

    private function cart(int $price = 100000, int $days = 2): void
    {
        $category = Category::firstOrCreate(['slug' => "c$days"],
            ['name' => "c$days", 'is_active' => true, 'model_defaults' => ['days' => $days]]);
        $slug = "p$price-$days";
        $model = ProductModel::create(['category_id' => $category->id, 'name' => $slug, 'slug' => "$slug-model"]);
        $model->forceFill(['price_ready' => true, 'price_revision' => 1])->save();
        DB::table('catalog_price_versions')->insert(['model_id' => $model->id, 'revision' => 1, 'editor' => 'test',
            'created_at' => now(), 'rates' => json_encode([
                'production' => [['from' => 1, 'amount' => $price]], 'design' => [], 'platform' => [['from' => 1, 'amount' => 0]],
                'packaging' => [['from' => 1, 'amount' => 0]], 'rate' => 0, 'factor' => 100, 'include_print' => false, 'additions' => [],
            ])]);
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => $slug,
            'price_toman' => $price, 'stock' => 10, 'is_active' => true, 'selection_enabled' => true]);
        $product = DB::table('products')->insertGetId(['product_model_id' => $model->id, 'name' => $slug, 'title' => $slug,
            'slug' => $slug, 'description' => 'd', 'status' => 'published', 'is_visible' => true, 'published_at' => now()->subDay()]);
        $this->publishProductFixture($product);
        DB::table('catalog_price_cards')->insert(['product_id' => $product, 'variant_id' => $variant, 'unit' => $price]);
        $this->postJson('/api/v1/cart', ['product_id' => $product, 'variant_id' => $variant, 'expected' => $price])->assertOk();
    }

    private function address(int $city = 1, bool $default = true): MarketplaceAddress
    {
        return $this->user->marketplaceAddresses()->create(['province_id' => 1, 'city_id' => $city, 'is_default' => $default,
            'details' => ['address_line' => 'خیابان آزمایشی ۱۲', 'recipient_is_other' => false]]);
    }

    private function method(string $kind = 'post', array $values = []): int
    {
        $courier = $kind === 'courier';

        return DB::table('shipping_methods')->insertGetId($values + [
            'kind' => $kind, 'name_fa' => $courier ? 'پیک' : 'پست', 'name_en' => $courier ? 'Courier' : 'Post',
            'cost' => 50000, 'days_min' => 0, 'days_max' => $courier ? 0 : 3,
            'weekdays' => $courier ? json_encode([1, 2, 3, 4, 5, 6, 7]) : null,
            'slots' => $courier ? json_encode([['key' => '09:00-12:00', 'from' => '09:00', 'to' => '12:00', 'capacity' => 1]]) : null,
        ]);
    }

    private function order(): int
    {
        return DB::table('orders')->insertGetId(['user_id' => $this->user->id, 'total_toman' => 1]);
    }

    public function test_longest_preparation_and_days_off_set_the_delivery_range(): void
    {
        $this->cart(100000, 1);
        $this->cart(200000, 2);
        $this->address();
        $this->method();
        DB::table('marketplace_settings')->update(['values' => json_encode(['holidays' => ['2027-01-02']])]);

        // 2 preparation days: 30 and 31 December; 1 January is Friday, 2 January a holiday.
        $this->getJson(self::API)->assertOk()->assertJsonPath('methods.0.from', '2026-12-31')
            ->assertJsonPath('methods.0.to', '2027-01-05')->assertJsonPath('method_id', DB::table('shipping_methods')->value('id'))
            ->assertJsonPath('shipping', 50000)->assertJsonPath('total', 350000);
    }

    /** F-254; a discount code (step 20) is applied after this basis. */
    public function test_shipping_is_free_from_the_goods_total_after_product_discounts(): void
    {
        $this->cart(1100000);
        $this->address();
        $this->method('post', ['free_from' => 1000000]);
        $this->getJson(self::API)->assertOk()->assertJsonPath('shipping', 0)->assertJsonPath('total', 1100000);

        DB::table('shipping_methods')->update(['free_from' => 1500000]);
        $this->getJson(self::API)->assertOk()->assertJsonPath('shipping', 50000)->assertJsonPath('methods.0.free_remaining', 400000);
    }

    public function test_a_full_courier_slot_clears_only_the_time(): void
    {
        $this->cart(100000, 0);
        $address = $this->address();
        $courier = $this->method('courier');
        $this->method();
        $this->postJson('/api/v1/cart/reserve')->assertOk();
        $this->putJson(self::API, ['method_id' => $courier])->assertOk()->assertJsonPath('problem', 'slot');
        // 1 January is Friday.
        $this->putJson(self::API, ['date' => '2027-01-01', 'slot' => '09:00-12:00'])->assertStatus(409)->assertJsonPath('code', 'slot');
        $this->putJson(self::API, ['date' => '2026-12-30', 'slot' => '09:00-12:00'])->assertOk()->assertJsonPath('problem', null);
        $this->postJson(self::API.'/confirm')->assertOk();

        $shipping = new Shipping;
        $order = $this->order();
        $this->assertTrue($shipping->book($order, $courier, '2026-12-30', '09:00-12:00'));
        $this->assertFalse($shipping->book($this->order(), $courier, '2026-12-30', '09:00-12:00'));

        $this->postJson(self::API.'/confirm')->assertStatus(409)->assertJsonPath('code', 'slot');
        $this->assertDatabaseHas('checkout_shipping', ['address_id' => $address->id, 'method_id' => $courier, 'date' => null, 'slot' => null]);
        $this->putJson(self::API, ['date' => '2026-12-30', 'slot' => '09:00-12:00'])->assertStatus(409);

        $shipping->release($order);
        $this->putJson(self::API, ['date' => '2026-12-30', 'slot' => '09:00-12:00'])->assertOk();
    }

    public function test_methods_follow_the_city_of_the_address(): void
    {
        $this->cart();
        $first = $this->address(1);
        $second = $this->address(2, false);
        $post = $this->method('post', ['cities' => '[1]']);
        $this->getJson(self::API)->assertJsonPath('address_id', $first->id)->assertJsonPath('method_id', $post);
        $this->putJson(self::API, ['method_id' => $post])->assertOk();

        $this->putJson(self::API, ['address_id' => $second->id])->assertOk()->assertJsonCount(0, 'methods')
            ->assertJsonPath('method_id', null);
        // The choice stays after the reservation ends.
        $this->travel(2)->hours();
        $this->getJson(self::API)->assertJsonPath('address_id', $second->id);

        $other = User::create(['first_name' => 'O', 'last_name' => 'T', 'type' => 'customer', 'is_active' => true, 'email' => 'other@example.test', 'password' => bcrypt('x')]);
        $foreign = $other->marketplaceAddresses()->create(['province_id' => 1, 'city_id' => 1, 'details' => []]);
        $this->putJson(self::API, ['address_id' => $foreign->id])->assertStatus(422);
    }

    public function test_an_incomplete_profile_cannot_continue_and_a_recipient_never_replaces_the_owner(): void
    {
        $this->user->forceFill(['first_name' => '', 'birth_date' => null])->save();
        $this->cart();
        $this->method();
        $this->postJson('/api/v1/cart/reserve')->assertOk();
        $this->getJson(self::API)->assertJsonPath('profile_missing', ['first_name', 'birth_date']);
        $this->postJson(self::API.'/confirm')->assertStatus(409)->assertJsonPath('code', 'profile');

        $province = $this->getJson('/api/fa/v1/account/address-locations')->json('data.0');
        $this->postJson(self::ADDRESSES, [
            'province_id' => $province['id'], 'city_id' => $province['cities'][0]['id'], 'address_line' => 'خیابان آزمایشی ۱۲',
            'plate' => '1', 'postal_code' => '1234567890', 'recipient_is_other' => true,
            'recipient_name' => 'دوست من', 'recipient_phone' => '09123334455',
        ])->assertCreated();
        $user = $this->user->fresh();
        $this->assertSame('', $user->first_name);
        $this->assertSame('Fixture', $user->last_name);
        $this->assertSame('09120000000', $user->phone);
    }

    public function test_guests_cannot_read_shipping(): void
    {
        $this->app['auth']->forgetGuards();
        $this->getJson(self::API, ['X-Cart-Key' => str_repeat('a', 64)])->assertUnauthorized();
    }

    public function test_the_panel_saves_methods_and_checks_permissions(): void
    {
        $url = '/api/v1/admin/shipping-methods';
        $this->getJson($url)->assertForbidden();
        $admin = User::create(['first_name' => 'A', 'last_name' => 'B', 'type' => 'admin', 'user_type' => 'Admin',
            'is_active' => true, 'email' => 'ship@example.test', 'password' => bcrypt('x')]);
        $this->actingAs($admin, 'api');
        $this->getJson($url)->assertForbidden();
        $admin->givePermissionTo('settings.view', 'settings.update');

        $data = ['kind' => 'courier', 'name_fa' => 'پیک', 'name_en' => 'Courier', 'cities' => [1], 'cost' => '۵۰۰۰۰', 'free_from' => null,
            'days_min' => 1, 'weekdays' => [1, 2], 'slots' => [['from' => '09:00', 'to' => '12:00', 'capacity' => 3]], 'is_active' => true];
        $saved = $this->postJson($url, $data)->assertCreated()->assertJsonPath('cost', 50000)
            ->assertJsonPath('slots.0.key', '09:00-12:00')->json();
        $this->putJson("$url/{$saved['id']}", ['cost' => 0, 'version' => 1] + $data)->assertOk()->assertJsonPath('version', 2);
        $this->putJson("$url/{$saved['id']}", ['version' => 1] + $data)->assertStatus(409);
        $this->postJson($url, ['slots' => [['from' => '12:00', 'to' => '09:00', 'capacity' => 1]]] + $data)->assertUnprocessable();
        $this->getJson($url)->assertOk()->assertJsonCount(31, 'locations');
    }
}
