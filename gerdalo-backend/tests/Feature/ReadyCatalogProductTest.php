<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\Design;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Services\DesignFiles;
use Modules\Users\Models\User;
use Tests\TestCase;

final class ReadyCatalogProductTest extends TestCase
{
    use RefreshDatabase;

    public function test_composition_reuses_raw_variants_and_design_with_colored_previews_and_scheduled_pricing(): void
    {
        Storage::fake('public');
        Storage::fake(DesignFiles::DISK);
        $this->seed(RolesAndPermissionsSeeder::class);
        $admin = User::create(['email' => 'composition-admin@example.test', 'first_name' => 'Test', 'last_name' => 'Admin',
            'password' => bcrypt('test'), 'type' => 'admin', 'user_type' => 'Admin', 'is_active' => true]);
        $admin->givePermissionTo(['catalog.products.create', 'catalog.products.view', 'catalog.products.update', 'catalog.products.publish',
            'catalog.images.manage', 'catalog.images.view', 'catalog.variants.view', 'catalog.variants.manage', 'catalog.inventory.adjust', 'designers.designs.view']);
        $designer = User::create(['email' => 'composition-designer@example.test', 'first_name' => 'Test', 'last_name' => 'Designer',
            'password' => bcrypt('test'), 'type' => 'customer', 'is_active' => true]);
        $designer->forceFill(['designer_status' => 'approved'])->save();
        $this->actingAs($admin, 'api');
        $policy = new DesignerProductType([
            'min_width' => 10, 'min_height' => 10, 'max_pixels' => 1000000, 'max_bytes' => 500000,
            'share_min_toman' => 100, 'share_max_toman' => 500,
        ]);
        $policy->product_type = 'mug';
        $policy->save();
        $design = Design::create(['designer_id' => $designer->id, 'product_type' => $policy->product_type]);
        $file = UploadedFile::fake()->image('design.webp', 60, 60);
        Storage::disk(DesignFiles::DISK)->put('preview/test.webp', file_get_contents($file->getRealPath()));
        $version = $design->versions()->create([
            'version' => 1, 'original_name' => 'Design.webp', 'mime_type' => 'image/webp',
            'width' => 60, 'height' => 60, 'size_bytes' => $file->getSize(), 'sha256' => str_repeat('a', 64),
            'original_path' => 'original/test.webp', 'preview_path' => 'preview/test.webp', 'created_at' => now(),
        ]);
        $version->update(['review_status' => 'approved']);
        $category = Category::create(['name' => 'Mugs', 'slug' => 'mugs']);
        $red = $this->post('/api/v1/admin/catalog/raw-products/media', [
            'kind' => 'photo', 'file' => UploadedFile::fake()->image('red.png', 100, 100),
        ], ['Accept' => 'application/json'])->assertCreated()->json('id');
        $blue = $this->post('/api/v1/admin/catalog/raw-products/media', [
            'kind' => 'photo', 'file' => UploadedFile::fake()->image('blue.png', 100, 100),
        ], ['Accept' => 'application/json'])->assertCreated()->json('id');
        $raw = $this->postJson('/api/v1/admin/catalog/raw-products', [
            'category_id' => $category->id, 'product_type' => 'mug', 'status' => 'published',
            'translations' => ['fa' => ['name' => 'ماگ خام', 'description' => 'برای چاپ']],
            'color_keys' => ['red', 'blue'], 'size_keys' => ['m'], 'options' => [],
            'print_areas' => [[
                'name' => 'Front', 'width_mm' => 200, 'height_mm' => 280, 'safe_margin_mm' => 10,
                'pixel_width' => 2400, 'pixel_height' => 3360, 'guide_media_id' => null,
            ]],
            'combinations' => array_map(fn (string $color) => [
                'color_key' => $color, 'size_key' => 'm', 'values' => [], 'price_toman' => 1200, 'stock' => 3, 'is_active' => true,
            ], ['red', 'blue']),
            'media' => [['media_id' => $red, 'color_key' => 'red', 'kind' => 'photo', 'is_default' => true]],
        ])->assertCreated()->json('id');
        $api = '/api/v1/admin/catalog/ready-products';
        $source = $this->getJson("$api/source/$raw")->assertOk()->assertJsonCount(2, 'variants')
            ->assertJsonPath('designs.0.id', $version->id)->assertJsonMissingPath('designs.0.original_path');
        $ids = array_column($source->json('variants'), 'id');
        $payload = [
            'raw_id' => $raw, 'design_version_id' => $version->id, 'variant_ids' => $ids, 'share_toman' => 200, 'status' => 'published',
            'placement' => ['x' => 20, 'y' => 20, 'width' => 50, 'height' => 50],
            'discount_percent' => 10, 'discount_starts_at' => now()->subDay()->toIso8601String(), 'discount_ends_at' => now()->addDay()->toIso8601String(),
            'translations' => ['fa' => ['name' => 'ماگ آماده', 'description' => 'با طرح آزمایشی', 'seo_title' => 'ماگ طرح‌دار']],
            'overrides' => [],
        ];
        $this->postJson($api, $payload)->assertUnprocessable()->assertJsonValidationErrors('previews');
        $this->assertDatabaseCount('products', 0);
        $payload['overrides'] = [['color_key' => 'blue', 'media_id' => $blue]];
        $this->postJson($api, array_replace($payload, ['share_toman' => 501]))->assertUnprocessable()->assertJsonValidationErrors('share_toman');
        $response = $this->postJson($api, $payload + ['base_price_toman' => 1])->assertCreated()
            ->assertJsonPath('original_price', 1400)->assertJsonPath('final_price', 1260);
        $id = $response->json('id');
        $this->getJson("$api/$id")->assertOk()->assertJsonPath('item.raw_id', $raw)
            ->assertJsonPath('item.overrides.0.file.id', $blue)->assertJsonPath('item.placement.x', 20);
        $slug = DB::table('products')->find($id)->slug;
        $this->getJson("/api/v1/products/$slug?locale=fa")->assertOk()->assertJsonPath('final_price', 1260)
            ->assertJsonPath('color_choices.0.key', 'red')->assertJsonPath('images.0.color_key', 'red')
            ->assertJsonPath('images.1.color_key', 'blue')->assertJsonPath('seo.seo_title', 'ماگ طرح‌دار')
            ->assertJsonPath('variants.0.stock', 3)->assertJsonMissingPath('variants.0.base_price_toman');
        $this->getJson("/api/v1/products/$slug?locale=en")->assertNotFound();
        $paths = DB::table('product_images')->where('product_id', $id)->pluck('stored_path')->all();
        Storage::disk('public')->assertExists($paths);
        DB::table('catalog_variants')->where('id', $ids[0])->update(['stock' => 1]);
        DB::table('products')->where('id', $id)->update(['discount_ends_at' => now()->subHour()]);
        $this->getJson("/api/v1/products/$slug?locale=fa")->assertOk()->assertJsonPath('final_price', 1400)
            ->assertJsonPath('discount_percent', 0)->assertJsonPath('variants.0.stock', 1);
        $this->getJson('/api/v1/admin/catalog/products?display_status=published')->assertOk()
            ->assertJsonPath('counts.published', 1)->assertJsonPath('products.data.0.display_stock', 4);

        $prices = "/api/v1/admin/catalog/prices/$raw";
        $this->getJson("/api/v1/products/$slug")->assertOk()->assertJsonPath('is_purchasable', false);
        $this->getJson($prices)->assertOk()->assertJsonPath('ready', false)->assertJsonPath('rates.production.0.amount', 1200);
        $rates = ['factor' => 100, 'rate' => 1000, 'include_print' => false, 'additions' => []];
        foreach (['production' => 100000, 'design' => 50000, 'platform' => 30000, 'packaging' => 2000] as $name => $amount) {
            $rates[$name] = [['from' => 1, 'amount' => $amount]];
        }
        $this->postJson($prices.'/simulate', ['rates' => $rates, 'quantity' => 1, 'factor' => 100])
            ->assertOk()->assertJsonPath('new', 200200)->assertJsonPath('affected', 1);
        $this->putJson($prices, ['revision' => 1, 'rates' => $rates])->assertOk()->assertJsonPath('revision', 2);
        $this->putJson($prices, ['revision' => 1, 'rates' => $rates])->assertConflict();
        $product = $this->getJson("/api/v1/products/$slug")->assertOk()->assertJsonPath('final_price', 200200)
            ->assertJsonPath('is_purchasable', true)->assertJsonPath('variants.0.unit_price', 200200);
        $item = ['product_id' => $id, 'variant_id' => $product->json('variants.0.id'), 'quantity' => 1];
        $this->postJson('/api/v1/catalog/quote', ['items' => [$item]])->assertOk()
            ->assertJsonPath('total', 200200)->assertJsonMissingPath('lines.0.net');
        $this->postJson('/api/v1/catalog/quote', ['items' => [$item + ['price' => 1]]])->assertUnprocessable();
        $rates['production'][0]['amount'] = 110000;
        $this->putJson($prices, ['revision' => 2, 'rates' => $rates])->assertOk();
        $this->getJson("/api/v1/products/$slug")->assertOk()->assertJsonPath('final_price', 211200);
        $old = $this->getJson($prices.'/versions/2')->assertOk()->json();
        $this->putJson($prices, ['revision' => 3, 'rates' => $old])->assertOk()->assertJsonCount(4, 'versions');
        $this->getJson("/api/v1/products/$slug")->assertOk()->assertJsonPath('final_price', 200200);
        $rates['design'][] = ['from' => 1, 'amount' => 40000];
        $this->putJson($prices, ['revision' => 4, 'rates' => $rates])->assertUnprocessable();

        $this->freezeTime();
        $discounts = '/api/v1/admin/catalog/discounts';
        $rule = ['scope' => 'color', 'targets' => ['blue'], 'percent' => 25,
            'starts_at' => now()->addMinute()->toIso8601String(), 'ends_at' => now()->addMinutes(2)->toIso8601String()];
        $this->postJson($discounts.'/preview', $rule)->assertOk()->assertJsonPath('rows.0.final', 150150);
        $this->assertDatabaseCount('catalog_discount_rules', 0);
        $this->postJson($discounts, $rule)->assertOk();
        $this->postJson($discounts, ['scope' => 'product', 'targets' => [(string) $id]] + $rule)->assertUnprocessable();
        $this->postJson($discounts, ['scope' => 'category', 'targets' => [(string) $category->id]] + $rule)->assertUnprocessable();
        $this->getJson('/api/v1/products?discounted=1')->assertJsonPath('total', 0);
        $this->travel(60)->seconds();
        $this->getJson('/api/v1/products?discounted=1')->assertOk()->assertJsonPath('data.0.final_price', 150150)
            ->assertJsonPath('data.0.color_key', 'blue')->assertJsonPath('data.0.discount_percent', 25);
        $this->getJson("/api/v1/products/$slug")->assertJsonPath('final_price', 200200);
        $this->getJson("/api/v1/products/$slug?deal=1")->assertJsonPath('final_price', 150150);
        $blueItem = ['variant_id' => $product->json('variants.1.id')] + $item;
        $this->postJson('/api/v1/catalog/quote', ['items' => [$blueItem]])->assertOk()
            ->assertJsonPath('total', 150150)->assertJsonPath('lines.0.discount', 50050);
        $this->postJson($prices.'/simulate', ['rates' => $old, 'quantity' => 1, 'factor' => 100])
            ->assertJsonPath('quote.lines.0.net.design', 50000);
        $this->travel(60)->seconds();
        $this->getJson("/api/v1/products/$slug?deal=1")->assertJsonPath('final_price', 200200);
        $this->getJson('/api/v1/products?discounted=1')->assertJsonPath('total', 0);

        $bulk = '/api/v1/admin/catalog/bulk';
        $rows = $this->getJson("$bulk/$raw")->assertOk()->json();
        DB::table('catalog_variants')->where('id', $rows[0]['variant_id'])->update(['reserved_stock' => 1]);
        $change = fn ($row, $amount) => ['amount' => $amount] + array_intersect_key($row, array_flip(['kind','model_id','variant_id','tier','version']));
        $price = $change($rows[2], 110000);
        $stock = $change($rows[0], 5);
        $workbook = new \Modules\Catalog\Services\CatalogWorkbook;
        foreach ([$change($rows[2], -1), $change($rows[0], 0), ['tier' => 9] + $price] as $invalid) {
            $file = $workbook->export([$invalid['kind'] === 'stock' ? $price : $stock, $invalid]);
            $this->post("$bulk/preview", ['file' => new UploadedFile($file, 'catalog.xlsx', null, null, true)], ['Accept' => 'application/json'])
                ->assertOk()->assertJsonCount(1, 'errors')->assertJsonCount(1, 'changes');
            $this->post("$bulk/apply", ['file' => new UploadedFile($file, 'catalog.xlsx', null, null, true)], ['Accept' => 'application/json'])
                ->assertUnprocessable();
            unlink($file);
            $this->assertDatabaseHas('catalog_variants', ['id' => $rows[0]['variant_id'], 'stock' => 1]);
            $this->assertDatabaseHas('product_models', ['id' => $raw, 'price_revision' => 4]);
        }
        $this->postJson("$bulk/apply", ['rows' => [$stock, $price]])->assertOk()->assertJsonCount(2, 'changes');
        $this->assertDatabaseHas('inventory_changes', ['variant_id' => $stock['variant_id'], 'after' => 5]);
        $this->getJson("/api/v1/products/$slug")->assertJsonPath('final_price', 211200);
        $this->postJson("$bulk/apply", ['rows' => [$stock, $price]])->assertUnprocessable();
    }
}
