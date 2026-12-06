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
            foreach ([['Blue', 1], ['Blue', 2], ['Red', 0]] as $index => [$color, $stock]) {
                $variant = DB::table('catalog_variants')->insertGetId([
                    'product_model_id' => $model, 'sku' => "sku-$i-$index", 'price_toman' => 100, 'stock' => $stock,
                ]);
                DB::table('content_translations')->insert([
                    'entity_type' => 'variant', 'variant_id' => $variant, 'locale' => 'fa', 'status' => 'published',
                    'color' => $color,
                ]);
            }
            $productId = DB::table('products')->insertGetId(['product_model_id' => $model, 'name' => "Product $i", 'slug' => "product-$i", 'published_at' => '2020-01-01']);
            $this->publishProductFixture($productId);
            if (in_array($i, [1, 24, 240], true)) {
                foreach (['newest', 'price_asc', 'price_desc', 'discount'] as $sort) {
                    DB::enableQueryLog();
                    DB::flushQueryLog();
                    $this->getJson('/api/v1/products?sort='.$sort)->assertOk()
                        ->assertJsonCount(min($i, 24), 'data')->assertJsonPath('total', $i)
                        ->assertJsonPath('data.0.colors', [['label' => 'Blue', 'swatch' => 'Blue']]);
                    $queries = DB::getQueryLog();
                    DB::disableQueryLog();
                    // Language lookup, pagination count, page, and one color query for the entire page.
                    $this->assertCount(4, $queries, "Catalog size $i, sort $sort");
                }
            }
        }
    }
}
