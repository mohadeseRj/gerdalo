<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Modules\Users\Models\User;
use Tests\TestCase;

final class MarketplaceOrderTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/fa/v1/account/orders';

    public function test_order_tabs_only_list_owned_orders_in_their_expected_states(): void
    {
        $fixture = ['first_name' => 'Order', 'last_name' => 'Fixture', 'password' => Hash::make('Order-fixture-123'), 'is_active' => true];
        $buyer = User::create(['type' => User::TYPE_CUSTOMER] + $fixture);
        $other = User::create(['type' => User::TYPE_DESIGNER] + $fixture);
        $admin = User::create(['type' => User::TYPE_ADMIN] + $fixture);
        $statuses = [
            'pending_payment', 'paid', 'processing', 'preparing', 'shipped', 'delivered', 'cancelled', 'refunded',
        ];
        $orders = [];
        foreach ($statuses as $status) {
            $orders[$status] = DB::table('orders')->insertGetId([
                'user_id' => $buyer->id, 'status' => $status, 'total_toman' => 100000, 'created_at' => now(),
            ]);
        }
        $otherOrder = DB::table('orders')->insertGetId(['user_id' => $other->id, 'status' => 'shipped', 'total_toman' => 50000]);

        $this->getJson(self::URL)->assertUnauthorized();
        $this->actingAs($admin, 'api')->getJson(self::URL)->assertForbidden();
        $this->actingAs($buyer, 'api')->getJson(self::URL.'?tab=unknown')->assertUnprocessable()
            ->assertJsonValidationErrors('tab');
        $all = $this->getJson(self::URL)->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')->assertJsonPath('total', 8)
            ->assertJsonPath('data.0.total_toman', 100000)->assertJsonMissingPath('data.0.user_id');
        $this->assertSame(array_reverse(array_values($orders)), array_column($all->json('data'), 'id'));
        foreach ([
            'current' => ['shipped', 'preparing', 'processing', 'paid', 'pending_payment'],
            'delivered' => ['delivered'],
            'cancelled' => ['refunded', 'cancelled'],
        ] as $tab => $expected) {
            $response = $this->getJson(self::URL.'?tab='.$tab.'&user_id='.$other->id)->assertOk();
            $this->assertSame($expected, array_column($response->json('data'), 'status'));
            $this->assertNotContains($otherOrder, array_column($response->json('data'), 'id'));
        }
        $this->getJson(self::URL.'?number='.$orders['paid'])->assertOk()->assertJsonPath('total', 1);
        $this->getJson(self::URL.'?number='.$otherOrder)->assertOk()->assertJsonPath('total', 0);
        $this->actingAs($other, 'api')->getJson(self::URL.'?tab=current')->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $otherOrder);
        $this->getJson(self::URL.'?tab=delivered')->assertOk()->assertJsonCount(0, 'data');
    }
}
