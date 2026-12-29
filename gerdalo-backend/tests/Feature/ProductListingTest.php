<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ProductListingTest extends TestCase
{
    use RefreshDatabase, \Tests\Support\CreatesPanelAccounts;
    use \Tests\PublishesCatalogFixtures;

    private function product(string $slug, int $price, int $discount, string $type, string $date): int
    {
        $c = DB::table('catalog_categories')->insertGetId(['name' => $type, 'slug' => $slug]);
        $m = DB::table('product_models')->insertGetId(['name' => $slug, 'slug' => $slug, 'category_id' => $c, 'product_type' => $type]);
        DB::table('catalog_variants')->insert(['product_model_id' => $m, 'sku' => $slug, 'price_toman' => $price, 'stock' => 0]);
        DB::table('catalog_variants')->insert(['product_model_id' => $m, 'sku' => $slug.'-inactive', 'price_toman' => 1, 'stock' => 9, 'is_active' => false]);
        $id = DB::table('products')->insertGetId(['name' => $slug, 'title' => 'عنوان '.$slug, 'slug' => $slug,
            'product_model_id' => $m, 'published_at' => $date, 'discount_percent' => $discount,
            'main_image_url' => '/images/'.$slug.'.webp']);
        $this->publishProductFixture($id);
        $this->publishFixture('category', 'catalog_categories', $c, ['name', 'slug']);
        return $c;
    }

    public function test_fields_single_price_source_and_half_up_discount(): void
    {
        $c = $this->product('mug', 101, 50, 'mug', '2020-01-01');
        $this->getJson('/api/v1/products')->assertOk()->assertJsonPath('data.0.name', 'mug')
            ->assertJsonPath('data.0.main_image_url', '/images/mug.webp')->assertJsonPath('data.0.category_id', $c)
            ->assertJsonPath('data.0.category_name', 'mug')->assertJsonPath('data.0.currency', 'TOMAN')
            ->assertJsonPath('data.0.original_price', 101)->assertJsonPath('data.0.final_price', 50)
            ->assertJsonPath('data.0.price', 50)->assertJsonPath('data.0.discount_amount', 51)
            ->assertJsonPath('data.0.has_discount', true);
        DB::table('catalog_variants')->where('sku', 'mug')->update(['price_toman' => 201]);
        $this->getJson('/api/v1/products')->assertJsonPath('data.0.final_price', 100);
    }

    public function test_search_filters_and_all_supported_orders(): void
    {
        $c = $this->product('alpha', 100, 0, 'mug', '2020-01-01');
        $this->product('beta', 300, 50, 'shirt', '2021-01-01');
        foreach (['price_asc' => 'alpha', 'price_desc' => 'beta', 'newest' => 'beta', 'discount' => 'beta'] as $sort => $slug) {
            $this->getJson('/api/v1/products?sort='.$sort)->assertOk()->assertJsonPath('data.0.slug', $slug);
        }
        foreach (['q=alpha', 'q='.urlencode('عنوان alpha'), 'category_id='.$c, 'type=mug', 'category_id='.$c.'&type=mug&q=alpha'] as $query) {
            $this->getJson('/api/v1/products?'.$query)->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.slug', 'alpha');
        }
        $this->getJson('/api/v1/products?q=%25')->assertJsonPath('total', 0);
        $this->getJson('/api/v1/products?category_id='.$c.'&type=shirt')->assertJsonPath('total', 0);
        foreach (['sort=unknown', 'category_id=-1', 'q[]=bad', 'type[]=bad'] as $query) {
            $this->getJson('/api/v1/products?'.$query)->assertStatus(422);
        }
    }

    public function test_no_discount_and_missing_active_variant(): void
    {
        $this->product('plain', 100, 0, 'mug', '2020-01-01');
        $this->getJson('/api/v1/products')->assertJsonPath('data.0.final_price', 100)->assertJsonPath('data.0.has_discount', false);
        DB::table('catalog_variants')->update(['is_active' => false]);
        $this->getJson('/api/v1/products')->assertJsonPath('data.0.price', null);
    }

    public function test_hub_previews_filter_before_pagination_and_keep_the_public_price_rules(): void
    {
        $category = $this->product('deal', 100, 25, 'mug', '2020-01-01');
        $this->product('lower-deal', 100, 10, 'mug', '2021-01-01');
        $this->product('sold-out', 100, 80, 'mug', '2022-01-01');
        $this->product('rounded-away', 1, 30, 'mug', '2023-01-01');
        $this->product('newest', 100, 0, 'shirt', '2024-01-01');
        DB::table('catalog_variants')->whereIn('sku', ['deal', 'lower-deal', 'rounded-away', 'newest'])
            ->update(['stock' => 1]);

        $this->getJson('/api/v1/products?purchasable=1&per_page=1')
            ->assertOk()->assertJsonPath('total', 4)->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.slug', 'newest');
        $this->getJson('/api/v1/products?purchasable=1&category_id='.$category)
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.slug', 'deal');
        $this->getJson('/api/v1/products?purchasable=1&discounted=1&sort=discount')
            ->assertOk()->assertJsonPath('total', 2)->assertJsonPath('data.0.slug', 'deal')
            ->assertJsonPath('data.1.slug', 'lower-deal');
        $this->getJson('/api/v1/products?per_page=25')->assertUnprocessable();
    }
    public function test_storefront_filters_match_one_variant_and_preserve_its_price(): void
    {
        $this->product('mug', 100, 0, 'mug', now()->subDay());
        $red = DB::table('catalog_variants')->where('sku', 'mug')->first();
        DB::table('catalog_variants')->where('id', $red->id)->update(['color_key' => 'red', 'stock' => 3]);
        DB::table('catalog_variants')->insert(['product_model_id' => $red->product_model_id, 'sku' => 'black',
            'color_key' => 'black', 'price_toman' => 250, 'stock' => 2]);
        DB::table('catalog_discount_rules')->insert(['batch' => (string) \Illuminate\Support\Str::uuid(),
            'actor_id' => $this->panelAccount(['type' => 'admin'], null)->id, 'scope' => 'color', 'target' => 'red', 'percent' => 20,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDay()]);
        $path = '/api/v1/catalog-listing?type=ready';
        $this->getJson($path.'&color=black&discount=1')->assertOk()->assertJsonPath('total', 0);
        $this->getJson($path.'&color=red,black&discount=1')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.variant_id', $red->id)->assertJsonPath('data.0.final_price', 80);
        $this->getJson($path.'&color=black&max_price=100')->assertOk()->assertJsonPath('total', 0);
        $this->getJson($path.'&color=black&page=999&sort=wrong&min_price=no')->assertOk()
            ->assertJsonPath('current_page', 1)->assertJsonPath('data.0.final_price', 250);
        $this->getJson($path.'&color=unknown&q=mug')->assertOk()->assertJsonPath('total', 1);
    }
}
