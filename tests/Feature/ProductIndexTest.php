<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ProductIndexTest extends TestCase
{
    use RefreshDatabase;
    use \Tests\PublishesCatalogFixtures;

    public function test_guest_only_sees_published_products_in_stable_pages(): void
    {
        foreach (range(1, 26) as $id) {
            $productId = DB::table('products')->insertGetId(['name' => 'محصول '.$id, 'slug' => 'product-'.$id,
                'published_at' => $id === 26 ? now()->addDay() : ($id === 25 ? null : now()->subDay())]);
            $this->publishProductFixture($productId);
        }
        $productId = DB::table('products')->insertGetId(['name' => 'جدید', 'slug' => 'new', 'published_at' => now()->subMinute()]);
        $this->publishProductFixture($productId);
        $first = $this->getJson('/api/v1/products')->assertOk()->assertJsonPath('total', 25)
            ->assertJsonPath('data.0.slug', 'new')->assertJsonCount(24, 'data');
        $second = $this->getJson('/api/v1/products?page=2')->assertOk()->assertJsonCount(1, 'data');
        $this->assertEmpty(array_intersect(array_column($first->json('data'), 'id'), array_column($second->json('data'), 'id')));
    }

    public function test_empty_catalog_and_invalid_page(): void
    {
        $this->getJson('/api/v1/products')->assertOk()->assertJsonCount(0, 'data');
        foreach (['0', '-1', 'abc', '1.5', '1000001'] as $page) {
            $this->getJson('/api/v1/products?page='.$page)->assertStatus(422);
        }
    }
}
