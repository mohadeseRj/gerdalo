<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\RawCatalogMedia;
use Modules\Users\Models\User;
use Tests\TestCase;

final class RawCatalogModelTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/v1/admin/catalog/raw-products';

    public function test_editor_tools_require_permission_and_only_published_items_are_visible(): void
    {
        $url = '/api/v1/admin/catalog/editor-tools';
        $this->getJson($url)->assertUnauthorized();
        $this->getJson("$url/1/preview")->assertUnauthorized();
        $this->admin();
        $this->postJson($url, ['kind' => 'font', 'fa' => 'فونت', 'published' => true])
            ->assertUnprocessable()->assertJsonValidationErrors(['license', 'commercial', 'file']);
        $id = $this->postJson($url, ['kind' => 'text', 'fa' => 'سلام', 'en' => 'Hello', 'arc' => 80, 'published' => false])
            ->assertCreated()->json('id');
        $this->getJson('/api/v1/editor?locale=fa')->assertOk()->assertJsonCount(0, 'tools');
        $this->postJson("$url/$id/publish")->assertOk();
        $this->getJson('/api/v1/editor?locale=fa')->assertOk()->assertJsonPath('tools.0.fa', 'سلام')
            ->assertJsonPath('tools.0.arc', 80)->assertJsonPath('minimum', 72)->assertJsonPath('warning', 150)
            ->assertJsonPath('maxKb', 20480);
        $this->putJson("$url/settings", ['maxKb' => 20481, 'formats' => ['png']])->assertUnprocessable();
        $this->putJson("$url/settings", ['maxKb' => 10240, 'formats' => ['png', 'svg']])->assertOk();
        $this->getJson('/api/v1/editor?locale=fa')->assertOk()->assertJsonCount(1, 'tools')
            ->assertJsonPath('formats', ['png', 'svg'])->assertJsonPath('maxKb', 10240);
    }

    public function test_editor_graphic_preview_is_private_until_publication(): void
    {
        Storage::fake('catalog_print_files');
        $this->admin();
        $url = '/api/v1/admin/catalog/editor-tools';
        $id = $this->post($url, ['kind' => 'graphic', 'fa' => 'نشان', 'category' => 'love',
            'published' => '0', 'file' => UploadedFile::fake()->image('graphic.png', 100, 100)],
            ['Accept' => 'application/json'])->assertCreated()->json('id');
        $this->get("/api/v1/editor-assets/$id")->assertNotFound();
        $this->get("$url/$id/preview")->assertOk()->assertHeader('Content-Type', 'image/webp');
        $this->postJson("$url/$id/publish")->assertOk();
        $this->get("/api/v1/editor-assets/$id")->assertOk();
    }

    public function test_incomplete_draft_is_private_and_does_not_change_inventory(): void
    {
        $this->admin();
        $draft = ['translations' => ['fa' => ['name' => 'نمونه']], 'print_areas' => []];
        $this->putJson(self::API.'/draft/0', ['snapshot' => $draft])->assertNoContent();
        $this->getJson(self::API.'/form')->assertOk()->assertJsonPath('draft.translations.fa.name', 'نمونه');
        $this->assertDatabaseCount('product_models', 0);
        $this->assertDatabaseCount('catalog_variants', 0);
    }

    public function test_raw_wizard_prices_and_personal_quote_use_server_rates(): void
    {
        $this->admin();
        Storage::fake('public');
        $input = $this->payload(Category::create(['name' => 'T-shirts', 'slug' => 't-shirts'])->id);
        $input['media'] = [['media_id' => $this->photo('cover.png')['id'], 'color_key' => null, 'kind' => 'photo', 'is_default' => true]];
        $input['print_areas'][0]['fee_toman'] = 300;
        $input['prices'] = [
            'production' => [['from' => 1, 'amount' => 1000]], 'design' => [['from' => 1, 'amount' => 500]],
            'platform' => [['from' => 1, 'amount' => 100]], 'packaging' => [['from' => 1, 'amount' => 20]],
            'factor' => 120, 'include_print' => false, 'rate' => 0,
            'additions' => ['["red","m",["یقه گرد"]]' => 50],
        ];
        $model = $this->postJson(self::API, $input)->assertCreated()->assertJsonPath('price_ready', true)
            ->assertJsonPath('combinations.0.price_toman', 1050)->json();
        $variant = DB::table('catalog_variants')->where('product_model_id', $model['id'])->where('color', 'قرمز')->value('id');
        $item = ['variant_id' => $variant, 'quantity' => 2];
        $this->postJson('/api/v1/catalog/quote', ['items' => [$item + ['areas' => [0, 0]]]])
            ->assertOk()->assertJsonPath('total', 3360)->assertJsonPath('lines.0.display.design', 0);
        $this->postJson('/api/v1/catalog/quote', ['items' => [$item + ['areas' => []]]])->assertOk()->assertJsonPath('total', 2760);
        $this->postJson('/api/v1/catalog/quote', ['items' => [$item + ['areas' => [1]]]])->assertUnprocessable();
        $this->postJson('/api/v1/catalog/quote', ['items' => [$item, $item]])->assertConflict();
        $input['prices']['factor'] = 240;
        $this->postJson(self::API, $input)->assertForbidden();
    }

    public function test_publication_requires_print_area_and_price_and_reservations_cannot_be_undercut(): void
    {
        $this->admin();
        Storage::fake('public');
        $category = Category::create(['name' => 'T-shirts', 'slug' => 't-shirts']);
        $input = $this->payload($category->id);
        $input['media'] = [['media_id' => $this->photo('cover.png')['id'], 'color_key' => null, 'kind' => 'photo', 'is_default' => true]];
        $this->postJson(self::API, ['print_areas' => []] + $input)->assertUnprocessable()->assertJsonValidationErrors('print_areas');
        $input['combinations'][0]['price_toman'] = 0;
        $this->postJson(self::API, $input)->assertUnprocessable()->assertJsonValidationErrors('price');
        $input['combinations'][0]['price_toman'] = 100;
        $id = $this->postJson(self::API, $input)->assertCreated()->json('id');
        $variant = DB::table('catalog_variants')->where('product_model_id', $id)->where('color', 'قرمز');
        app(\Modules\Catalog\Services\RawCatalogInventory::class)->changeReservation($variant->value('id'), 2);
        $this->getJson(self::API.'/'.$id)->assertOk()->assertJsonPath('item.combinations.0.reserved_stock', 2);
        $input['combinations'][0]['stock'] = 1;
        $this->putJson(self::API.'/'.$id, $input + ['version' => 1])->assertUnprocessable()->assertJsonValidationErrors('combinations');
        $this->assertSame(3, (int) $variant->value('stock'));
        $this->assertSame(1, ProductModel::find($id)->raw_version);
    }

    public function test_restock_publishes_once_for_the_subscribed_combination(): void
    {
        $this->admin();
        $admin = auth('api')->user();
        Storage::fake('public');
        $category = Category::create(['name' => 'T-shirts', 'slug' => 't-shirts']);
        $input = $this->payload($category->id);
        $input['media'] = [['media_id' => $this->photo('cover.png')['id'], 'color_key' => null, 'kind' => 'photo', 'is_default' => true]];
        $input['combinations'][0]['stock'] = 0;
        $id = $this->postJson(self::API, $input)->assertCreated()->json('id');
        $variant = DB::table('catalog_variants')->where('product_model_id', $id)->where('stock', 0)->value('id');
        $buyer = User::create(['first_name' => 'Buyer', 'last_name' => 'Test', 'type' => 'customer', 'password' => bcrypt('fixture'), 'is_active' => true]);
        $this->actingAs($buyer, 'api')->postJson("/api/v1/raw-products/$id/restock", ['variant_id' => $variant])->assertNoContent();
        $input['combinations'][0]['stock'] = 1;
        $this->actingAs($admin, 'api')->putJson(self::API.'/'.$id, $input + ['version' => 1])->assertOk();
        $this->putJson(self::API.'/'.$id, $input + ['version' => 2])->assertOk();
        $this->assertSame('restock', $buyer->notifications()->sole()->data['kind']);
        $this->assertDatabaseCount('catalog_restock_requests', 0);
    }

    public function test_raw_model_reuses_variants_and_publishes_only_with_a_default_photo(): void
    {
        $this->admin();
        Storage::fake('public');
        $category = Category::create(['name' => 'T-shirts', 'slug' => 't-shirts']);
        $legacy = ProductModel::create(['category_id' => $category->id, 'name' => 'Legacy', 'slug' => 'legacy']);
        $input = $this->payload($category->id);
        $this->postJson(self::API, $input)->assertUnprocessable()->assertJsonValidationErrors('media');
        $this->assertDatabaseCount('product_models', 1);
        $cover = $this->photo('cover.png');
        $red = $this->photo('red.jpg');
        $input['media'] = [
            ['media_id' => $cover['id'], 'color_key' => null, 'kind' => 'photo', 'is_default' => true],
            ['media_id' => $red['id'], 'color_key' => 'red', 'kind' => 'photo', 'is_default' => true],
        ];
        $result = $this->postJson(self::API, $input)->assertCreated()->assertJsonPath('combinations.0.price_toman', 120000)
            ->assertJsonPath('media.1.color_key', 'red')->assertJsonPath('print_areas.0.pixel_width', 2400);
        $id = $result->json('id');
        $url = self::API.'/'.$id;
        $public = '/api/v1/raw-products/'.rawurlencode($result->json('slug'));
        $this->getJson("$public?locale=fa")->assertOk()->assertJsonPath('name', 'تی‌شرت خام')->assertJsonPath('photo', $cover['url'])
            ->assertJsonPath('colors.0.photo', $red['url'])->assertJsonPath('colors.1.photo', null)->assertJsonMissingPath('print_areas');
        $this->getJson("$public?locale=en")->assertNotFound();
        $editor = '/api/v1/editor/'.rawurlencode($result->json('slug'));
        $this->getJson("$editor?locale=fa")->assertOk()->assertJsonPath('areas.0.pixel_width', 2400)
            ->assertJsonPath('areas.0.side', 'front')->assertJsonMissingPath('areas.0.guide_media_id');
        $this->getJson("$editor?locale=en")->assertNotFound();
        $this->getJson(self::API.'?q=تی‌شرت&category_id='.$category->id)->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('counts.published', 1)->assertJsonPath('items.0.stock', 6)->assertJsonPath('items.0.price_toman', 120000);
        $this->getJson(self::API.'/'.$legacy->id)->assertNotFound();
        $this->assertDatabaseHas('catalog_variants', ['product_model_id' => $id, 'color' => 'قرمز', 'size' => 'M']);
        $this->assertDatabaseCount('inventory_changes', 2);

        $duplicateDefault = $input;
        $duplicateDefault['media'][] = $input['media'][1];
        $this->putJson($url, $duplicateDefault + ['version' => 1])->assertUnprocessable()
            ->assertJsonValidationErrors('media.2.is_default');
        $input['color_keys'] = ['red'];
        $input['combinations'] = [$input['combinations'][0]];
        $input['combinations'][0]['stock'] = 1;
        $input['status'] = 'inactive';
        $this->putJson($url, $input + ['version' => 1])->assertOk()->assertJsonPath('version', 2)->assertJsonCount(1, 'combinations');
        $this->putJson($url, $input + ['version' => 1])->assertConflict();
        $this->getJson("$public?locale=fa")->assertNotFound();
        $this->assertDatabaseHas('catalog_variants', ['product_model_id' => $id, 'color' => 'آبی', 'selection_enabled' => false, 'stock' => 3]);
        $this->assertDatabaseHas('inventory_changes', ['before' => 3, 'after' => 1, 'delta' => -2]);
    }

    public function test_server_checks_file_contents_sizes_and_private_access(): void
    {
        $this->admin();
        Storage::fake('public');
        Storage::fake(RawCatalogMedia::PRIVATE_DISK);

        $this->post(self::API.'/media', ['kind' => 'photo', 'file' => UploadedFile::fake()->image('big.png')->size(5121)], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('file');
        $this->post(self::API.'/media', ['kind' => 'photo', 'file' => UploadedFile::fake()->createWithContent('script.png', '<?php echo "test";')], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('file');
        $this->post(self::API.'/media', ['kind' => 'mockup', 'file' => UploadedFile::fake()->createWithContent('wrong.ai', 'plain text')], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('file');

        $path = tempnam(sys_get_temp_dir(), 'catalog-print-test-');
        try {
            $archive = new \ZipArchive;
            $this->assertTrue($archive->open($path, \ZipArchive::CREATE | \ZipArchive::OVERWRITE));
            $archive->addFromString('instructions.txt', 'Print guide');
            $archive->close();
            $zip = UploadedFile::fake()->createWithContent('mockup.zip', file_get_contents($path));
        } finally {
            unlink($path);
        }
        $file = $this->post(self::API.'/media', ['kind' => 'mockup', 'file' => $zip], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('url', null)->assertJsonMissingPath('path')->json('id');
        $record = DB::table('media')->find($file);
        $this->assertNotSame('mockup.zip', $record->filename);
        Storage::disk(RawCatalogMedia::PRIVATE_DISK)->assertExists($record->path);
        Storage::disk('public')->assertMissing($record->path);
        $this->get(self::API.'/media/'.$file.'/file')->assertOk()->assertHeader('Content-Type', 'application/octet-stream')
            ->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->getJson('/api/fa/v1/media/'.$file)->assertOk()->assertJsonPath('data.url', null);

        $category = Category::create(['name' => 'Mugs', 'slug' => 'mugs']);
        $input = $this->payload($category->id);
        $input['status'] = 'draft';
        $input['media'] = [['media_id' => $file, 'color_key' => 'red', 'kind' => 'mockup', 'is_default' => false]];
        $input['print_areas'][0]['guide_media_id'] = $file;
        $this->postJson(self::API, $input)->assertCreated()->assertJsonPath('print_areas.0.guide.url', null);
        $this->deleteJson('/api/fa/v1/media/'.$file)->assertConflict();

        config(['catalog.raw_models.print_file_max_kb' => 1]);
        $this->post(self::API.'/media', ['kind' => 'mockup', 'file' => $zip->size(2)], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('file');
        $admin = User::create(['email' => 'raw-reader@example.test', 'first_name' => 'Test', 'last_name' => 'Reader',
            'password' => bcrypt('test'), 'type' => 'admin', 'user_type' => 'Admin', 'is_active' => true]);
        $this->actingAs($admin, 'api')->getJson(self::API.'/media/'.$file.'/file')->assertForbidden();
    }

    public function test_public_raw_page_shares_the_product_address_and_shows_print_areas(): void
    {
        $this->admin();
        Storage::fake('public');
        $category = Category::create(['name' => 'T-shirts', 'slug' => 't-shirts',
            'model_defaults' => ['days' => 3, 'specs' => ['جنس'], 'sizes' => 'M: 50cm']])->id;
        $input = $this->payload($category);
        $input['translations']['fa']['print_description'] = 'پس‌زمینه شفاف باشد';
        $input['specifications'] = ['جنس' => 'پنبه'];
        $input['media'] = [['media_id' => $this->photo('cover.png')['id'], 'color_key' => null, 'kind' => 'photo', 'is_default' => true]];
        $input['extra_photos'] = [
            ['color_key' => 'red', 'side' => 'sample', 'media_id' => $this->photo('sample.png')['id']],
            ['color_key' => 'red', 'side' => 'back', 'media_id' => $this->photo('back.png')['id']],
        ];
        $input['print_areas'][0] += ['frame' => ['x' => 0.2, 'y' => 0.2, 'width' => 0.5, 'height' => 0.6], 'fee_toman' => 900];
        $first = $this->postJson(self::API, $input)->assertCreated()->json();
        $other = $this->postJson(self::API, $input)->assertCreated()->json();

        $page = $this->getJson('/api/v1/raw-products/'.rawurlencode($first['slug']).'/page?locale=fa')->assertOk()
            ->assertJsonPath('id', $first['id'])
            ->assertJsonPath('variants.0.size_key', 'm')->assertJsonPath('variants.0.color_key', 'red')
            ->assertJsonPath('gallery.1.side', 'back')->assertJsonPath('gallery.2.side', 'sample')
            ->assertJsonPath('areas.0.width_mm', 200)->assertJsonPath('areas.0.frame.width', 0.5)
            ->assertJsonMissingPath('areas.0.fee_toman')
            ->assertJsonPath('specifications.0.value', 'پنبه')->assertJsonPath('preparation_days', 3)
            ->assertJsonPath('print_description', 'پس‌زمینه شفاف باشد')
            ->assertJsonPath('upload.minimum', 72)->assertJsonPath('upload.maxKb', 20480)
            ->assertJsonPath('similar.0.id', $other['id'])->assertJsonPath('similar.0.kind', 'raw')
            ->assertJsonPath('samples', []);
        $this->assertStringNotContainsString('catalog_print_files', $page->getContent());
        $this->getJson('/api/v1/raw-products/missing/page?locale=fa')->assertNotFound();

        $this->assertTrue(\Modules\Catalog\Services\AdminTranslationService::slugOwner('product', 'fa', $first['slug'], null));
        $this->assertFalse(\Modules\Catalog\Services\AdminTranslationService::slugOwner('category', 'fa', $first['slug'], null));
    }

    public function test_artist_benefit_stays_off_the_raw_page(): void
    {
        $this->getJson('/api/v1/site-content/product?locale=en')->assertOk()
            ->assertJsonPath('benefits', ['Printed just for you', 'Supports the artist'])
            ->assertJsonPath('raw_benefits', ['Printed just for you']);
    }

    private function admin(): void
    {
        $this->seed(RolesAndPermissionsSeeder::class);
        $actor = User::create(['email' => 'raw-admin@example.test', 'first_name' => 'Test', 'last_name' => 'Admin',
            'password' => bcrypt('test'), 'type' => 'admin', 'user_type' => 'Admin', 'is_active' => true]);
        $actor->givePermissionTo(['catalog.products.create', 'catalog.products.view', 'catalog.products.update', 'catalog.products.publish',
            'catalog.images.manage', 'catalog.images.view', 'catalog.variants.manage', 'catalog.inventory.adjust']);
        $this->actingAs($actor, 'api');
    }

    private function photo(string $name): array
    {
        return $this->post(self::API.'/media', ['kind' => 'photo', 'file' => UploadedFile::fake()->image($name, 30, 30)], ['Accept' => 'application/json'])
            ->assertCreated()->json();
    }

    private function payload(int $category): array
    {
        return [
            'category_id' => $category, 'status' => 'published',
            'translations' => ['fa' => ['name' => 'تی‌شرت خام', 'description' => 'تی‌شرت برای چاپ']],
            'color_keys' => ['red', 'blue'], 'size_keys' => ['m'],
            'options' => [['name' => 'مدل', 'values' => ['یقه گرد']]],
            'combinations' => array_map(fn (string $color) => [
                'color_key' => $color, 'size_key' => 'm', 'values' => ['یقه گرد'], 'price_toman' => 120000, 'stock' => 3, 'is_active' => true,
            ], ['red', 'blue']),
            'media' => [],
            'print_areas' => [[
                'name' => 'جلو', 'width_mm' => 200, 'height_mm' => 280,
                'safe_margin_mm' => 10, 'pixel_width' => 2400, 'pixel_height' => 3360, 'guide_media_id' => null,
            ]],
        ];
    }
}
