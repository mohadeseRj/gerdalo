<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

final class MarketplaceWishlistTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const URL = '/api/fa/v1/account/wishlist';

    public function test_marketplace_user_can_save_and_remove_only_their_own_public_products(): void
    {
        $fixture = ['first_name' => 'Wishlist', 'last_name' => 'Fixture', 'password' => Hash::make('Wishlist-fixture-123'), 'is_active' => true];
        $owner = User::create(['type' => User::TYPE_CUSTOMER] + $fixture);
        $other = User::create(['type' => User::TYPE_DESIGNER] + $fixture);
        $admin = User::create(['type' => User::TYPE_ADMIN] + $fixture);
        $first = $this->product('saved-product');
        $second = $this->product('other-product');
        $hidden = $this->product('hidden-product', 'draft');

        $this->getJson(self::URL)->assertUnauthorized();
        $this->putJson(self::URL.'/'.$first)->assertUnauthorized();
        $this->actingAs($admin, 'api')->getJson(self::URL)->assertForbidden();
        $this->putJson(self::URL.'/'.$first)->assertForbidden();
        $this->actingAs($owner, 'api')->putJson(self::URL.'/'.$hidden.'?locale=fa')->assertNotFound();
        $this->putJson(self::URL.'/'.$first.'?locale=en')->assertNotFound();
        $this->putJson(self::URL.'/'.$first.'?locale=fa', ['user_id' => $other->id])->assertNoContent();
        $this->putJson(self::URL.'/'.$first.'?locale=fa')->assertNoContent();
        $this->assertDatabaseCount('product_favorites', 1);
        $this->getJson(self::URL.'/ids')->assertOk()->assertJsonPath('data', [$first]);

        $page = $this->getJson(self::URL.'?locale=fa')->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.slug', 'saved-product')
            ->assertJsonPath('data.0.is_purchasable', false);
        $page->assertJsonMissingPath('data.0.user_id');
        $this->actingAs($other, 'api')->getJson(self::URL)->assertOk()->assertJsonCount(0, 'data');
        $this->deleteJson(self::URL.'/'.$first)->assertNoContent();
        $this->putJson(self::URL.'/'.$second)->assertNoContent();

        DB::table('products')->where('id', $first)->update(['status' => 'draft']);
        $this->actingAs($owner, 'api')->getJson(self::URL)->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::URL.'/ids')->assertOk()->assertJsonPath('data', [$first]);
        $this->deleteJson(self::URL.'/'.$first)->assertNoContent();
        $this->deleteJson(self::URL.'/'.$first)->assertNoContent();
        $this->getJson(self::URL.'/ids')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($other, 'api')->getJson(self::URL)->assertOk()->assertJsonPath('data.0.id', $second);
    }

    private function product(string $slug, string $status = 'published'): int
    {
        $id = DB::table('products')->insertGetId([
            'name' => $slug, 'slug' => $slug, 'status' => $status, 'is_visible' => true, 'published_at' => now()->subDay(),
        ]);
        $this->publishProductFixture($id);

        return $id;
    }
}
