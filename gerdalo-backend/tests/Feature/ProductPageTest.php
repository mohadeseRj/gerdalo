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
use Modules\Catalog\Services\RestockRequests;
use Modules\Users\Models\User;
use Tests\TestCase;

final class ProductPageTest extends TestCase
{
    use RefreshDatabase;

    private const RAW = '/api/v1/admin/catalog/raw-products';
    private const ACCOUNT = '/api/fa/v1/account';

    private User $admin;
    private User $buyer;
    private array $rawPayload;
    private int $raw;
    private Design $design;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Storage::fake(DesignFiles::DISK);
        $this->seed(RolesAndPermissionsSeeder::class);
        $this->admin = User::create(['email' => 'page-admin@example.test', 'first_name' => 'Page', 'last_name' => 'Admin',
            'password' => bcrypt('test'), 'type' => 'admin', 'user_type' => 'Admin', 'is_active' => true]);
        $this->admin->givePermissionTo(['catalog.products.create', 'catalog.products.view', 'catalog.products.update', 'catalog.products.publish',
            'catalog.images.manage', 'catalog.images.view', 'catalog.variants.view', 'catalog.variants.manage', 'catalog.inventory.adjust', 'designers.designs.view']);
        $designer = User::create(['first_name' => 'Page', 'last_name' => 'Designer', 'password' => bcrypt('test'), 'type' => 'customer', 'is_active' => true]);
        $designer->forceFill(['designer_status' => 'approved'])->save();
        $this->buyer = User::create(['first_name' => 'Buyer', 'last_name' => 'Fixture', 'password' => bcrypt('test'), 'type' => 'customer', 'is_active' => true]);
        $this->actingAs($this->admin, 'api');

        $policy = new DesignerProductType(['min_width' => 10, 'min_height' => 10, 'max_pixels' => 1000000, 'max_bytes' => 500000,
            'share_min_toman' => 100, 'share_max_toman' => 500]);
        $policy->product_type = 'mug';
        $policy->save();
        $this->design = Design::create(['designer_id' => $designer->id, 'product_type' => 'mug']);
        $file = UploadedFile::fake()->image('design.webp', 60, 60);
        Storage::disk(DesignFiles::DISK)->put('preview/test.webp', file_get_contents($file->getRealPath()));
        $this->design->versions()->create(['version' => 1, 'original_name' => 'Design.webp', 'mime_type' => 'image/webp',
            'width' => 60, 'height' => 60, 'size_bytes' => $file->getSize(), 'sha256' => str_repeat('a', 64),
            'original_path' => 'original/test.webp', 'preview_path' => 'preview/test.webp', 'created_at' => now()])
            ->update(['review_status' => 'approved']);

        $category = Category::create(['name' => 'Mugs', 'slug' => 'mugs',
            'model_defaults' => ['days' => 3, 'specs' => ['جنس'], 'sizes' => 'M | 10']]);
        $photo = $this->post(self::RAW.'/media', ['kind' => 'photo', 'file' => UploadedFile::fake()->image('red.png', 100, 100)],
            ['Accept' => 'application/json'])->assertCreated()->json('id');
        $this->rawPayload = [
            'category_id' => $category->id, 'product_type' => 'mug', 'status' => 'published',
            'translations' => ['fa' => ['name' => 'ماگ خام', 'description' => 'برای چاپ']],
            'color_keys' => ['red'], 'size_keys' => ['m'], 'options' => [], 'specifications' => ['جنس' => 'سرامیک'],
            'print_areas' => [['name' => 'Front', 'width_mm' => 200, 'height_mm' => 280, 'safe_margin_mm' => 10,
                'pixel_width' => 2400, 'pixel_height' => 3360, 'guide_media_id' => null]],
            'combinations' => [['color_key' => 'red', 'size_key' => 'm', 'values' => [], 'price_toman' => 1200, 'stock' => 3, 'is_active' => true]],
            'media' => [['media_id' => $photo, 'color_key' => 'red', 'kind' => 'photo', 'is_default' => true]],
        ];
        $tier = fn (int $amount) => [['from' => 1, 'amount' => $amount]];
        $this->raw = $this->postJson(self::RAW, $this->rawPayload + ['prices' => ['production' => $tier(1200), 'design' => $tier(100),
            'platform' => $tier(0), 'packaging' => $tier(0), 'factor' => 100, 'include_print' => false, 'rate' => 0, 'additions' => []]])
            ->assertCreated()->assertJsonPath('price_ready', true)->json('id');
    }

    public function test_back_in_stock_notifies_once_and_links_to_the_same_combination(): void
    {
        [$id, $slug] = $this->ready('ماگ آماده');
        $variant = $this->getJson("/api/v1/products/$slug?locale=fa")->assertOk()->json('variants.0.id');
        $this->getJson("/api/v1/products/$id/details?locale=fa")->assertOk()
            ->assertJsonPath("variant_keys.$variant.color", 'red')->assertJsonPath("variant_keys.$variant.size", 'm')
            ->assertJsonPath('color_choices.0.key', 'red')->assertJsonPath('sizes.0.key', 'm')
            ->assertJsonPath('preparation_days', 3)->assertJsonPath('size_guide.text', 'M | 10')
            ->assertJsonPath('specifications.0.value', 'سرامیک')->assertJsonPath('intro.0', 'برای چاپ');

        $this->actingAs($this->buyer, 'api')->putJson(self::ACCOUNT."/restock/$variant", ['product_id' => $id])->assertStatus(409);
        $this->stock(0, 1);
        $this->actingAs($this->buyer, 'api')->putJson(self::ACCOUNT."/restock/$variant", ['product_id' => $id])->assertNoContent();
        $this->putJson(self::ACCOUNT."/restock/$variant", ['product_id' => $id])->assertNoContent();
        $this->assertDatabaseCount('catalog_restock_requests', 1);
        $this->getJson(self::ACCOUNT.'/restock?locale=fa')->assertOk()->assertJsonPath('data.0.variant_id', $variant);

        $this->actingAs($this->admin, 'api')->getJson('/api/v1/admin/catalog/restock-requests')->assertOk()
            ->assertJsonPath('0.waiting', 1)->assertJsonPath('0.raw_model_id', $this->raw);

        $this->stock(5, 2);
        $this->stock(6, 3);
        RestockRequests::dispatch();

        $data = $this->buyer->notifications()->sole()->data;
        $this->assertSame("/products/$slug/?color=red&size=m", $data['path']);
        $this->assertStringContainsString('ماگ آماده', $data['body']['fa']);
        $this->assertDatabaseCount('catalog_restock_requests', 0);
        $this->assertDatabaseHas('notice_deliveries', ['channel' => 'sms']);
    }

    public function test_notice_without_size_or_name_reads_cleanly_and_keeps_a_language_neutral_color(): void
    {
        $this->assertSame('white', \Modules\Catalog\Services\ProductPage::colorKey('سفید'));
        $this->assertSame('white', \Modules\Catalog\Services\ProductPage::colorKey('White'));
        $this->buyer->forceFill(['first_name' => ''])->save();
        \Modules\Users\Notifications\NoticePublisher::publish($this->buyer, 'restock', [
            'product' => 'ماگ', 'color' => 'سفید', 'size' => '', 'slug' => 'mug', 'color_key' => 'white', 'size_key' => '',
        ]);

        $data = $this->buyer->notifications()->sole()->data;
        $this->assertSame('محصول ماگ در رنگ سفید موجود شد.', $data['body']['fa']);
        $this->assertSame('/products/mug/?color=white', $data['path']);
    }

    public function test_cancelled_request_is_not_notified(): void
    {
        [$id, $slug] = $this->ready('ماگ آماده');
        $variant = $this->getJson("/api/v1/products/$slug?locale=fa")->json('variants.0.id');
        $this->stock(0, 1);
        $this->actingAs($this->buyer, 'api')->putJson(self::ACCOUNT."/restock/$variant", ['product_id' => $id])->assertNoContent();
        $this->deleteJson(self::ACCOUNT."/restock/$variant")->assertNoContent();
        $this->actingAs($this->admin, 'api');
        $this->stock(5, 2);
        $this->assertSame(0, $this->buyer->notifications()->count());
    }

    public function test_favorites_hold_all_three_types_and_keep_removed_items(): void
    {
        [$id] = $this->ready('ماگ آماده');
        $this->actingAs($this->buyer, 'api')->putJson(self::ACCOUNT."/favorites/ready/$id?locale=fa")->assertNoContent();
        $this->travel(1)->minutes();
        $this->putJson(self::ACCOUNT."/favorites/raw/$this->raw?locale=fa")->assertNoContent();
        $this->putJson(self::ACCOUNT."/favorites/raw/$this->raw?locale=fa")->assertNoContent();
        $this->putJson(self::ACCOUNT.'/favorites/design/999?locale=fa')->assertNotFound();
        $this->getJson(self::ACCOUNT.'/favorites/ids')->assertOk()
            ->assertJsonPath('data.ready', [$id])->assertJsonPath('data.raw', [$this->raw])->assertJsonPath('data.design', []);
        $this->getJson(self::ACCOUNT.'/favorites?locale=fa')->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.type', 'raw')->assertJsonPath('data.0.product.kind', 'raw')
            ->assertJsonPath('data.1.product.kind', 'ready');
        $this->getJson(self::ACCOUNT.'/favorites?locale=fa&type=ready')->assertOk()->assertJsonCount(1, 'data');

        DB::table('products')->where('id', $id)->update(['status' => 'draft']);
        $this->getJson(self::ACCOUNT.'/favorites?locale=fa&type=ready')->assertOk()
            ->assertJsonPath('data.0.product', null)->assertJsonPath('data.0.name', 'ماگ آماده');
        $this->deleteJson(self::ACCOUNT."/favorites/ready/$id")->assertNoContent();
        $this->deleteJson(self::ACCOUNT."/favorites/raw/$this->raw")->assertNoContent();
        $this->getJson(self::ACCOUNT.'/favorites?locale=fa')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_rows_never_repeat_and_the_panel_controls_them_and_the_address(): void
    {
        [$first, $slug] = $this->ready('اول');
        [$second] = $this->ready('دوم');
        [$third] = $this->ready('سوم');
        $rows = $this->getJson("/api/v1/products/$first/rows?locale=fa")->assertOk()->assertJsonCount(2, 'same_design');
        $this->assertSame([], $rows->json('similar'));
        $this->assertSame([], $rows->json('designer'));

        // A different design leaves the other products to the manual rows.
        $other = Design::create(['designer_id' => $this->design->designer_id, 'product_type' => 'mug']);
        $version = $other->versions()->create(['version' => 1, 'original_name' => 'B.webp', 'mime_type' => 'image/webp', 'width' => 60,
            'height' => 60, 'size_bytes' => 10, 'sha256' => str_repeat('b', 64), 'original_path' => 'original/b.webp',
            'preview_path' => 'preview/b.webp', 'created_at' => now()]);
        DB::table('products')->whereIn('id', [$second, $third])->update(['design_version_id' => $version->id]);

        $page = "/api/v1/admin/catalog/products/$first/page";
        $this->actingAs($this->buyer, 'api')->putJson($page, ['similar_ids' => [], 'companion_ids' => []])->assertForbidden();
        $this->actingAs($this->admin, 'api')->putJson($page, ['similar_ids' => [$first], 'companion_ids' => []])->assertUnprocessable();
        $this->putJson($page, ['similar_ids' => [], 'companion_ids' => [$second]])->assertOk();
        // One companion is not a row (F-153).
        $this->assertSame([], $this->getJson("/api/v1/products/$first/rows?locale=fa")->json('companions'));
        $this->putJson($page, ['similar_ids' => [$third], 'companion_ids' => [$second, $third], 'slugs' => ['fa' => 'mug-new']])
            ->assertOk()->assertJsonPath('slugs.fa', 'mug-new');
        $result = $this->getJson("/api/v1/products/$first/rows?locale=fa")->assertOk()->assertJsonPath('similar.0.id', $third);
        $this->assertSame([], $result->json('companions'));
        $this->assertDatabaseHas('seo_redirects', ['old_url' => "/products/$slug", 'new_url' => '/products/mug-new', 'code' => 308]);
    }

    public function test_purchase_benefits_are_managed_per_language(): void
    {
        $this->getJson('/api/v1/site-content/product?locale=fa')->assertOk()
            ->assertJsonPath('benefits.0', 'مخصوص تو چاپ می‌شه')->assertJsonPath('shipping.0', 'پست');
        $this->getJson('/api/v1/site-content/product?locale=en')->assertOk()->assertJsonPath('benefits.1', 'Supports the artist');
    }

    private function ready(string $name): array
    {
        $this->actingAs($this->admin, 'api');
        $ids = array_column($this->getJson("/api/v1/admin/catalog/ready-products/source/$this->raw")->assertOk()->json('variants'), 'id');
        $id = $this->postJson('/api/v1/admin/catalog/ready-products', [
            'raw_id' => $this->raw, 'design_version_id' => $this->design->versions()->value('id'), 'variant_ids' => $ids,
            'share_toman' => 200, 'status' => 'published', 'placement' => ['x' => 20, 'y' => 20, 'width' => 50, 'height' => 50],
            'discount_percent' => 0, 'translations' => ['fa' => ['name' => $name, 'description' => 'داستان طرح']], 'overrides' => [],
        ])->assertCreated()->json('id');

        return [$id, DB::table('products')->where('id', $id)->value('slug')];
    }

    private function stock(int $stock, int $version): void
    {
        $payload = $this->rawPayload;
        $payload['combinations'][0]['stock'] = $stock;
        $this->actingAs($this->admin, 'api')->putJson(self::RAW."/$this->raw", $payload + ['version' => $version])->assertOk();
    }
}
