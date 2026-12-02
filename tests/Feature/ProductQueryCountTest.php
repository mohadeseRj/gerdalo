<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ProductQueryCountTest extends TestCase
{
    use RefreshDatabase;
    use \Tests\PublishesCatalogFixtures;

    public function test_query_count_does_not_grow_with_catalog_size(): void
    {
        $category = DB::table('catalog_categories')->insertGetId(['name' => 'Test', 'slug' => 'test']);
        foreach (range(1, 240) as $i) {
            $model = DB::table('product_models')->insertGetId(['category_id' => $category, 'name' => "Model $i", 'slug' => "model-$i"]);
            DB::table('catalog_variants')->insert(['product_model_id' => $model, 'sku' => "sku-$i", 'price_toman' => 100, 'stock' => 1]);
            $productId = DB::table('products')->insertGetId(['product_model_id' => $model, 'name' => "Product $i", 'slug' => "product-$i", 'published_at' => '2020-01-01']);
            $this->publishProductFixture($productId);
            if (in_array($i, [1, 24, 240], true)) {
                foreach (['newest', 'price_asc', 'price_desc', 'discount'] as $sort) {
                    DB::enableQueryLog();
                    DB::flushQueryLog();
                    $this->getJson('/api/v1/products?sort='.$sort)->assertOk()->assertJsonCount(min($i, 24), 'data')->assertJsonPath('total', $i);
                    $queries = DB::getQueryLog();
                    DB::disableQueryLog();
                    // One language lookup plus the existing count and page queries.
                    $this->assertCount(3, $queries, "Catalog size $i, sort $sort");
                }
            }
        }
    }
}
