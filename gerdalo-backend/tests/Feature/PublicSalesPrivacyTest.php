<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Testing\TestResponse;
use Modules\Catalog\Services\SalesRanking;

/** No public answer carries a sales count or the designer's income, while bestseller order still works. */
final class PublicSalesPrivacyTest extends StudioWorkFixture
{
    private const PRIVATE_KEYS = '/^(sold|units|sales|sales_count|sold_count|designer_share_toman|share_toman|income|earnings?|revenue|views)$/';

    public function test_public_answers_hold_no_sales_or_income_and_bestsellers_still_come_first(): void
    {
        $slug = 'sara-'.$this->owner->id;
        $this->owner->translations()->updateOrCreate(['locale' => 'fa'], ['entity_type' => 'designer', 'name' => 'Sara',
            'slug' => $slug, 'status' => 'published', 'published_at' => now()]);
        $this->submit(['tags' => ['کوهستان']] + $this->draft);
        $this->actingAs($this->admin, 'api');
        $this->postJson(self::ADMIN.'/1/decision', ['revision' => 2, 'decision' => 'approve'])->assertOk();

        // The older product is the one that sold, so only its sales can put it first.
        $links = DB::table('studio_work_products')->orderBy('product_id')->get();
        DB::table('products')->where('id', $links[0]->product_id)->update(['published_at' => now()->subDays(3)]);
        $variant = DB::table('catalog_variants')->where('product_model_id',
            DB::table('products')->where('id', $links[0]->product_id)->value('product_model_id'))->first();
        $order = DB::table('orders')->insertGetId($this->row('orders', ['user_id' => $this->owner->id,
            'status' => 'delivered', 'paid_at' => now()->subDay()]));
        DB::table('order_lines')->insert($this->row('order_lines', ['order_id' => $order, 'quantity' => 41,
            'product_id' => $links[0]->product_id, 'source_variant_id' => $variant->source_variant_id]));
        app(SalesRanking::class)->refresh();
        Cache::flush();
        $this->assertSame(41, SalesRanking::units('ready')[$links[0]->product_id]);

        $productSlug = $this->getJson('/api/v1/catalog-listing')->assertOk()->json('data.0.slug');
        $designSlug = $this->getJson('/api/v1/catalog-listing?type=design')->assertOk()->json('data.0.slug');
        $rawSlug = $this->getJson('/api/v1/catalog-listing?type=raw')->assertOk()->json('data.0.slug');
        $id = $links[0]->product_id;

        foreach (['/api/v1/catalog-listing', '/api/v1/catalog-listing?sort=bestseller', '/api/v1/catalog-listing?hub=1',
            '/api/v1/catalog-listing?type=design&sort=bestseller', '/api/v1/catalog-listing?type=raw&sort=bestseller',
            '/api/v1/products', '/api/v1/products?sort=bestseller', "/api/v1/products/$productSlug",
            "/api/v1/products/$id/details", "/api/v1/products/$id/rows", "/api/v1/design-pages/$designSlug",
            "/api/v1/raw-products/$rawSlug", "/api/v1/raw-products/$rawSlug/page", '/api/v1/designers?sort=popular',
            "/api/v1/designers/$slug", "/api/v1/designers/$slug/works?tab=products&sort=bestseller",
            "/api/v1/designers/$slug/works?tab=designs&sort=bestseller", '/api/v1/seller-guide'] as $url) {
            $this->assertNoPrivateKeys($this->getJson($url)->assertOk(), $url);
        }

        $first = (int) $id;
        foreach (['/api/v1/catalog-listing?sort=bestseller', '/api/v1/products?sort=bestseller',
            "/api/v1/designers/$slug/works?tab=products&sort=bestseller"] as $url) {
            $data = $this->getJson($url)->json('data.data') ?? $this->getJson($url)->json('data');
            $this->assertSame($first, (int) $data[0]['id'], $url);
        }
    }

    private function assertNoPrivateKeys(TestResponse $response, string $url): void
    {
        $body = $response->json();
        $walk = function (mixed $value) use (&$walk, $url): void {
            if (!is_array($value)) return;
            foreach ($value as $key => $child) {
                $this->assertDoesNotMatchRegularExpression(self::PRIVATE_KEYS, (string) $key, $url);
                $walk($child);
            }
        };
        $walk($body);
    }

    /** Fills the required columns this test does not care about. */
    private function row(string $table, array $values): array
    {
        foreach (Schema::getColumns($table) as $column) {
            ['name' => $name, 'type_name' => $type] = $column;
            if ($column['nullable'] || $column['auto_increment'] || $column['default'] !== null || array_key_exists($name, $values)) continue;
            $values[$name] = str_contains(strtolower($type), 'int') ? 1 : (str_contains($name, '_at') ? now() : (str_contains($type, 'text') ? '{}' : 'x')); // MariaDB checks JSON columns
        }

        return $values;
    }
}
