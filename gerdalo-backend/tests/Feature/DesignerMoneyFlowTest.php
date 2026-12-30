<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Modules\Users\Services\Money\Earnings;
use Modules\Users\Services\Money\Ledger;

/** A studio design bought on its ready product books the designer's share at payment (F-349, F-350). */
final class DesignerMoneyFlowTest extends StudioWorkFixture
{
    public function test_disabling_one_model_stops_only_its_offer_and_notifies_the_designer(): void
    {
        $this->submit($this->draft);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', [
            'revision' => 2, 'decision' => 'approve',
        ])->assertOk();
        [$model, $other] = array_keys($this->rawInputs);
        $offers = DB::table('studio_work_products')->pluck('product_id', 'product_model_id');
        $input = $this->rawInputs[$model];
        unset($input['prices']);
        $input['status'] = 'inactive';
        $input['version'] = 1;
        $url = '/api/v1/admin/catalog/raw-products/'.$model;
        $this->putJson($url, $input)->assertOk();
        $this->assertDatabaseHas('products', ['id' => $offers[$model], 'status' => 'draft', 'is_visible' => false]);
        $this->assertDatabaseHas('studio_work_products', ['product_id' => $offers[$model], 'stopped' => true, 'customizable' => false]);
        $this->assertDatabaseHas('products', ['id' => $offers[$other], 'status' => 'published', 'is_visible' => true]);
        $this->assertDatabaseHas('studio_works', ['id' => 1, 'status' => 'published']);
        $this->assertSame(1, $this->owner->notifications()->where('data->kind', 'model_stopped')->count());
        $input['version'] = 2;
        $this->putJson($url, $input)->assertOk();
        $this->assertSame(1, $this->owner->notifications()->where('data->kind', 'model_stopped')->count());
        $buyer = User::create(['first_name' => 'Sara', 'last_name' => 'Buyer', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        $this->actingAs($buyer, 'api');
        foreach ([$model, $other] as $id) {
            $product = $offers[$id];
            $variant = DB::table('catalog_variants')->where('product_model_id',
                DB::table('products')->where('id', $product)->value('product_model_id'))->value('id');
            $response = $this->postJson('/api/v1/cart', ['variant_id' => $variant, 'product_id' => $product, 'expected' => 1620]);
            if ($id === $model) $response->assertJsonPath('code', 'unavailable');
            else $response->assertOk();
        }
        $this->assertDatabaseCount('cart_lines', 1);
    }

    public function test_reactivation_restores_only_the_offer_stopped_by_the_model(): void
    {
        $this->submit($this->draft);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', [
            'revision' => 2, 'decision' => 'approve',
        ])->assertOk();
        [$model, $other] = array_keys($this->rawInputs);
        $offers = DB::table('studio_work_products')->pluck('product_id', 'product_model_id');
        DB::table('products')->where('id', $offers[$other])->update(['status' => 'draft', 'is_visible' => false]);
        $input = $this->rawInputs[$model];
        unset($input['prices']);
        $url = '/api/v1/admin/catalog/raw-products/'.$model;
        $this->putJson($url, ['status' => 'inactive', 'version' => 1] + $input)->assertOk();
        $this->putJson($url, ['status' => 'published', 'version' => 2] + $input)->assertOk();
        $this->assertDatabaseHas('products', ['id' => $offers[$model], 'status' => 'published', 'is_visible' => true]);
        $this->assertDatabaseHas('studio_work_products', ['product_id' => $offers[$model], 'stopped' => false, 'customizable' => true]);
        $this->assertDatabaseHas('products', ['id' => $offers[$other], 'status' => 'draft', 'is_visible' => false]);
    }

    public function test_a_paid_sale_of_a_studio_product_is_pending_income(): void
    {
        $this->actingAs($this->owner, 'api');
        $model = array_key_first($this->draft['models']);
        $this->get('/api/fa/v1/designer/templates/'.$model.'/0')->assertOk()->assertHeader('Content-Type', 'application/pdf');
        $this->submit($this->draft);
        $this->actingAs($this->admin, 'api');
        $this->postJson(self::ADMIN.'/1/decision', ['revision' => 2, 'decision' => 'approve'])->assertOk();
        $product = DB::table('studio_work_products')->value('product_id');
        $variant = DB::table('catalog_variants')->where('product_model_id', DB::table('products')->where('id', $product)->value('product_model_id'))->value('id');

        $buyer = User::create(['first_name' => 'Sara', 'last_name' => 'Customer', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        $buyer->forceFill(['national_id' => '0012345679', 'birth_date' => '1990-01-01', 'gender' => 'female', 'phone' => '09121112233'])->save();
        $buyer->marketplaceAddresses()->create(['province_id' => 1, 'city_id' => 1, 'is_default' => true,
            'details' => ['address_line' => 'خیابان ۱۲', 'recipient_is_other' => false]]);
        $method = DB::table('shipping_methods')->insertGetId(['kind' => 'post', 'name_fa' => 'پست', 'name_en' => 'Post',
            'cost' => 50000, 'days_min' => 1, 'days_max' => 3]);
        $this->actingAs($buyer, 'api');
        $this->postJson('/api/v1/cart', ['variant_id' => $variant, 'product_id' => $product, 'expected' => 1620])->assertOk();
        $this->putJson('/api/v1/cart/'.DB::table('cart_lines')->value('id'), ['quantity' => 3])->assertOk();
        $this->postJson('/api/v1/cart/reserve')->assertOk();
        $this->putJson('/api/v1/cart/shipping', ['method_id' => $method])->assertOk();
        $quote = $this->getJson('/api/v1/cart/checkout')->assertOk()->json('quote');
        $url = $this->postJson('/api/v1/cart/checkout/pay', ['quote' => $quote])->assertOk()->json('url');
        $back = $this->post('/api/v1/payments/test-gateway/'.basename($url), ['outcome' => 'paid'])->assertRedirect()->headers->get('Location');
        $this->get($back)->assertRedirect();

        $this->assertSame('paid', Order::latest('id')->value('status'));
        $this->assertSame([1500, 3, 'Art'], array_values((array) DB::table('designer_earnings')
            ->first(['share_toman', 'quantity', 'name'])));
        $this->assertSame(1500, Ledger::balances($this->owner->id)['pending']);

        $this->actingAs($this->owner, 'api');
        $this->getJson('/api/fa/v1/designer/sales')->assertOk()->assertJsonPath('data.current.units', 3)
            ->assertJsonPath('data.current.income', 1500);
        DB::table('orders')->update(['status' => 'cancelled']);
        $this->getJson('/api/fa/v1/designer/sales')->assertOk()->assertJsonPath('data.current.units', 0);
        DB::table('orders')->update(['status' => 'paid']);

        // A copyright report keeps the pending income until it is settled (F-364).
        $this->actingAs($this->admin, 'api');
        $revision = fn () => (int) DB::table('studio_works')->where('id', 1)->value('revision');
        $this->postJson(self::ADMIN.'/1/control', ['revision' => $revision(), 'action' => 'stop',
            'reason' => 'گزارش حق مالکیت', 'hold_income' => true])->assertOk();
        DB::table('orders')->update(['status' => 'delivered', 'shipped_at' => now()]);
        $this->travel(16)->days();
        app(Earnings::class)->sweep();
        $this->assertSame([1500, 0], array_values(array_intersect_key(Ledger::balances($this->owner->id), ['pending' => 0, 'available' => 0])));

        $this->postJson(self::ADMIN.'/1/control', ['revision' => $revision(), 'action' => 'release_income'])->assertOk();
        app(Earnings::class)->sweep();
        $this->assertSame([0, 1500], array_values(array_intersect_key(Ledger::balances($this->owner->id), ['pending' => 0, 'available' => 0])));
    }
}
