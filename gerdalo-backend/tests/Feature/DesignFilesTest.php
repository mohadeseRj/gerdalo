<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Services\DesignFiles;
use Modules\Users\Models\User;
use Tests\Support\CreatesPanelAccounts;
use Tests\TestCase;

class DesignFilesTest extends TestCase
{
    use CreatesPanelAccounts, RefreshDatabase;

    private const ROUTE = '/api/fa/v1/designer/designs';
    private const SETTINGS = '/api/v1/admin/designer-product-types';
    private const CATALOG = '/api/v1/admin/catalog/designs';
    private const POLICY = [
        'min_width' => 80, 'min_height' => 80, 'max_pixels' => 50000, 'max_bytes' => 40000,
        'share_min_toman' => 2000, 'share_max_toman' => 10000,
    ];

    private function user(string $type = 'designer', bool $accepted = true): User
    {
        return $this->panelAccount(['type' => $type, 'last_name' => 'Designer'], acceptedTerms: $accepted);
    }

    private function type(bool $configured = true): void
    {
        $category = DB::table('catalog_categories')->insertGetId(['name' => 'Mugs', 'slug' => 'mugs']);
        DB::table('product_models')->insert(['category_id' => $category, 'name' => 'Raw mug', 'slug' => 'mug', 'product_type' => 'mug']);
        if ($configured) DB::table('designer_product_types')->insert(['product_type' => 'mug'] + self::POLICY);
    }

    private function raster(string $extension, int $width = 100, int $height = 100, string $suffix = ''): UploadedFile
    {
        $image = imagecreatetruecolor($width, $height);
        ob_start();
        match ($extension) {
            'png' => imagepng($image),
            'jpg' => imagejpeg($image),
            'webp' => imagewebp($image),
        };
        $bytes = ob_get_clean();

        return UploadedFile::fake()->createWithContent('art.'.$extension, $bytes.$suffix);
    }

    public function test_three_formats_and_versioning_keep_originals_private(): void
    {
        $private = Storage::fake(DesignFiles::DISK);
        $public = Storage::fake('public');
        $this->type();
        $this->actingAs($this->user(), 'api');
        $first = $this->postJson(self::ROUTE, ['product_type' => 'mug', 'file' => $this->raster('png')])->assertCreated();
        $design = $first->json('data.design_id');
        $first->assertJsonPath('data.version', 1)->assertJsonPath('data.mime_type', 'image/png')
            ->assertJsonPath('data.original_name', 'art.png')->assertJsonMissingPath('data.original_path');
        foreach (['jpg' => 'jpeg', 'webp' => 'webp'] as $extension => $mime) {
            $this->postJson(self::ROUTE.'/'.$design.'/versions', ['file' => $this->raster($extension)])
                ->assertCreated()->assertJsonPath('data.mime_type', 'image/'.$mime);
        }
        $this->getJson(self::ROUTE)->assertOk()->assertJsonPath('data.0.versions.0.version', 3)->assertJsonCount(1, 'data.0.versions');
        $this->getJson(self::ROUTE.'/'.$design)->assertOk()->assertJsonCount(3, 'data.versions');
        $stored = DesignVersion::findOrFail($first->json('data.id'));
        $this->assertSame($stored->sha256, hash('sha256', $private->get($stored->original_path)));
        $this->assertSame('image/webp', getimagesizefromstring($private->get($stored->preview_path))['mime']);
        $this->assertCount(6, $private->allFiles());
        $this->assertSame([], $public->allFiles());
        $media = self::ROUTE.'/'.$design.'/versions/'.$stored->id;
        $this->get($media.'/download')->assertOk()->assertDownload("design-$design-v1.png");
        $this->get($media.'/preview')->assertOk()->assertHeader('Content-Type', 'image/webp');
        $this->actingAs($this->user(), 'api')->getJson($media.'/preview')->assertNotFound();
        $this->getJson($media.'/download')->assertNotFound();
        $this->postJson(self::ROUTE.'/'.$design.'/versions', ['file' => $this->raster('png')])->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->getJson($media.'/download')->assertUnauthorized();
        $staff = $this->user('admin');
        $this->actingAs($staff, 'api')->getJson('/api/v1/admin/designs/'.$design.'/versions/'.$stored->id.'/download')->assertForbidden();
        $staff->givePermissionTo('designers.designs.view');
        $this->get('/api/v1/admin/designs/'.$design.'/versions/'.$stored->id.'/download')->assertOk();
    }

    public function test_catalog_filters_and_reviews_designs_using_print_settings_and_private_previews(): void
    {
        Storage::fake(DesignFiles::DISK);
        $this->type();
        DB::table('designer_product_types')->where('product_type', 'mug')->update(['max_pixels' => 1000000]);
        $owner = $this->user();
        $other = $this->user();
        $this->actingAs($owner, 'api');
        $file = $this->raster('png', 800, 700);
        $create = fn (string $name, bool $send = true) => $this->postJson(self::ROUTE, [
            'product_type' => 'mug', 'submit_for_review' => $send,
            'file' => UploadedFile::fake()->createWithContent($name, file_get_contents($file->getRealPath())),
        ])->assertCreated()->json('data');
        $pending = $create('art%line.png');
        $draft = $create('draft.png', false);
        $older = $create('older.png');
        $this->postJson(self::ROUTE.'/'.$older['design_id'].'/versions', [
            'file' => UploadedFile::fake()->createWithContent('current.png', file_get_contents($file->getRealPath())),
        ])->assertCreated();
        $this->actingAs($other, 'api');
        $rejected = $create('other.png');

        $staff = $this->user('admin');
        $this->actingAs($staff, 'api')->getJson(self::CATALOG)->assertForbidden();
        $staff->givePermissionTo('designers.designs.view');
        $this->getJson(self::CATALOG)->assertOk()->assertJsonPath('counts.pending_review', 3)
            ->assertJsonPath('counts.draft', 1)->assertJsonCount(4, 'items');
        $this->getJson(self::CATALOG.'?status=draft&designer_id='.$owner->id)->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('counts.pending_review', 2)->assertJsonPath('items.0.id', $draft['design_id']);
        $this->getJson(self::CATALOG.'?q=%25')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('items.0.title', 'art%line.png');
        $item = self::CATALOG.'/'.$pending['design_id'].'/versions/'.$pending['id'];
        $this->getJson($item)->assertOk()->assertJsonPath('status', 'pending_review')->assertJsonMissingPath('original_path')
            ->assertJsonMissingPath('preview_path')->assertJsonMissingPath('sha256');
        $this->getJson(self::CATALOG.'/'.$draft['design_id'].'/versions/'.$pending['id'].'/preview')->assertNotFound();
        $preview = $this->get($item.'/preview')->assertOk()->assertHeader('Content-Type', 'image/webp');
        $this->assertLessThanOrEqual(640, getimagesizefromstring($preview->getContent())[0]);
        $thumbnail = $this->get($item.'/preview?thumbnail=1')->assertOk()->assertHeader('Content-Type', 'image/webp');
        $this->assertLessThanOrEqual(96, getimagesizefromstring($thumbnail->getContent())[0]);
        $this->getJson($item.'/download')->assertNotFound();

        $rawId = (int) DB::table('product_models')->where('slug', 'mug')->value('id');
        $rawSettings = ['color_keys' => [], 'size_keys' => [], 'options' => []];
        $combination = array_key_first(app(\Modules\Catalog\Services\RawCatalogInventory::class)->coordinates($rawSettings));
        DB::table('product_models')->where('id', $rawId)->update(['raw_status' => 'published', 'raw_settings' => json_encode($rawSettings)]);
        $variant = ['stock' => 2, 'price_toman' => 1200, 'raw_combination_key' => $combination];
        DB::table('catalog_variants')->insert(['product_model_id' => $rawId, 'sku' => 'design-raw'] + $variant);
        $secondId = DB::table('product_models')->insertGetId([
            'category_id' => DB::table('catalog_categories')->where('slug', 'mugs')->value('id'),
            'name' => 'Other raw mug', 'slug' => 'second-raw-mug', 'product_type' => 'mug',
            'raw_status' => 'published', 'raw_settings' => json_encode($rawSettings),
        ]);
        DB::table('catalog_variants')->insert(['product_model_id' => $secondId, 'sku' => 'second-design-raw'] + $variant);
        $this->postJson($item.'/approve')->assertForbidden();
        $staff->givePermissionTo(['designers.designs.approve', 'designers.designs.reject']);
        $this->postJson($item.'/approve', ['model_ids' => [], 'share_toman' => 4000])
            ->assertUnprocessable()->assertJsonValidationErrors('model_ids');
        $this->postJson($item.'/approve', ['model_ids' => [$rawId], 'share_toman' => 10001])
            ->assertUnprocessable()->assertJsonValidationErrors('share_toman');
        $this->postJson($item.'/approve', ['model_ids' => [99999999], 'share_toman' => 4000])
            ->assertUnprocessable()->assertJsonValidationErrors('model_ids');
        $this->postJson($item.'/approve', ['model_ids' => [$rawId], 'share_toman' => 4000])
            ->assertOk()->assertJsonPath('data.review_status', 'approved');
        $this->getJson($item)->assertOk()->assertJsonPath('share_toman', 4000)->assertJsonPath('model_ids', [$rawId]);
        $this->postJson($item.'/approve')->assertConflict();
        $ready = '/api/v1/admin/catalog/ready-products/source/';
        $this->seed(\Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder::class);
        $staff->givePermissionTo('catalog.products.view');
        $allowed = $this->getJson($ready.$rawId)->assertOk()->json('designs');
        $this->assertSame(4000, collect($allowed)->firstWhere('id', $pending['id'])['review_share_toman']);
        $otherDesigns = $this->getJson($ready.$secondId)->assertOk()->json('designs');
        $this->assertNotContains($pending['id'], array_column($otherDesigns, 'id'));
        $this->postJson($item.'/deactivate')->assertOk()->assertJsonPath('data.review_status', 'inactive');
        $available = $this->getJson($ready.$rawId)->assertOk()->json('designs');
        $this->assertNotContains($pending['id'], array_column($available, 'id'));
        $this->postJson($item.'/reactivate')->assertOk()->assertJsonPath('data.review_status', 'approved');

        $reject = self::CATALOG.'/'.$rejected['design_id'].'/versions/'.$rejected['id'].'/reject';
        $this->postJson($reject, ['reason' => '  '])->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->postJson($reject, ['reason' => 'Please clean the edge.'])->assertOk()->assertJsonPath('data.review_status', 'rejected');
        $this->actingAs($owner, 'api')->getJson(self::ROUTE.'/'.$rejected['design_id'])->assertNotFound();
        $submit = self::ROUTE.'/'.$draft['design_id'].'/versions/'.$draft['id'].'/submit';
        $this->actingAs($other, 'api')->postJson($submit)->assertNotFound();
        $this->getJson(self::ROUTE.'/'.$rejected['design_id'])->assertOk()->assertJsonPath('data.versions.0.review_reason', 'Please clean the edge.');
        $this->actingAs($owner, 'api')->postJson($submit)->assertOk()->assertJsonPath('data.review_status', null);
    }

    public function test_invalid_files_and_limits_are_rejected_before_storage(): void
    {
        $disk = Storage::fake(DesignFiles::DISK);
        $this->type();
        $this->actingAs($this->user(), 'api');
        $valid = $this->raster('png');
        $cases = [
            [UploadedFile::fake()->createWithContent('fake.png', 'MZ not a raster file'), 'format'],
            [UploadedFile::fake()->createWithContent('broken.png', substr(file_get_contents($valid->getRealPath()), 0, -8)), 'invalid'],
            [$this->raster('png', suffix: '%PDF-1.6'), 'invalid'],
            [$this->raster('jpg', suffix: 'second file'), 'invalid'],
            [$this->raster('webp', suffix: 'second file'), 'invalid'],
            [$this->raster('png', 60, 100), 'dimensions'],
            [$this->raster('png', 500, 300), 'pixels'],
            [$this->raster('png', suffix: str_repeat('A', 41000)), 'size'],
        ];
        foreach ($cases as [$file, $error]) {
            $this->postJson(self::ROUTE, ['product_type' => 'mug', 'file' => $file])
                ->assertUnprocessable()->assertJsonPath('errors.file.0', 'design.'.$error);
        }
        $this->assertDatabaseCount('designs', 0);
        $this->assertSame([], $disk->allFiles());
    }

    public function test_disk_failure_cleans_original_and_rolls_back_record(): void
    {
        $disk = Storage::fake(DesignFiles::DISK);
        $partial = \Mockery::mock($disk);
        $partial->shouldReceive('put')->once()->andReturn(false);
        Storage::shouldReceive('disk')->with(DesignFiles::DISK)->andReturn($partial);
        $this->type();
        $this->actingAs($this->user(), 'api')->postJson(self::ROUTE, ['product_type' => 'mug', 'file' => $this->raster('png')])->assertServerError();
        $this->assertDatabaseCount('designs', 0);
        $this->assertDatabaseCount('design_versions', 0);
        $this->assertSame([], $disk->allFiles());
    }

    public function test_terms_access_rate_limit_and_settings_audit(): void
    {
        $this->type(false);
        $admin = $this->user('admin');
        $this->actingAs($admin, 'api')->getJson(self::SETTINGS)->assertForbidden();
        $admin->givePermissionTo('designers.types.manage');
        $this->getJson(self::SETTINGS)->assertOk()->assertJsonPath('data.0.settings', null);
        $this->putJson(self::SETTINGS.'/mug', self::POLICY)->assertOk()->assertJsonPath('data.version', 1);
        $this->putJson(self::SETTINGS.'/mug', ['max_bytes' => 50000] + self::POLICY)->assertOk()->assertJsonPath('data.version', 2);
        $this->assertDatabaseHas('logs', ['actor_id' => $admin->id, 'action' => 'designer_type.updated']);
        $designer = $this->user(accepted: false);
        $this->actingAs($designer, 'api')->postJson(self::ROUTE, ['product_type' => 'mug', 'file' => $this->raster('png')])->assertForbidden();
        for ($i = 0; $i < 9; $i++) {
            $this->postJson(self::ROUTE)->assertUnprocessable();
        }
        $this->postJson(self::ROUTE)->assertTooManyRequests();
        $designer->forceFill(['is_active' => false])->save();
        $this->actingAs($designer, 'api')->getJson(self::ROUTE)->assertForbidden();
    }
}
