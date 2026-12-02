<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Services\DesignFiles;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Tests\TestCase;

class DesignFilesTest extends TestCase
{
    use RefreshDatabase;

    private const ROUTE = '/api/fa/v1/designer/designs';
    private const SETTINGS = '/api/v1/admin/designer-product-types';
    private const POLICY = [
        'min_width' => 80, 'min_height' => 80, 'max_pixels' => 50000, 'max_bytes' => 40000,
        'share_min_toman' => 2000, 'share_max_toman' => 10000,
    ];

    private function user(string $type = 'designer', bool $accepted = true): User
    {
        $user = User::create([
            'first_name' => 'Fixture', 'last_name' => 'Designer', 'email' => uniqid().'@example.test',
            'type' => $type, 'is_active' => true, 'password' => bcrypt('Fixture-123'),
        ]);
        $user->forceFill(['designer_status' => DesignerAccess::APPROVED, 'email_verified_at' => now()])->save();
        if ($type === 'designer') {
            $user->assignRole('designer');
            if ($accepted) DB::table('designer_terms_acceptances')->insert(['designer_id' => $user->id, 'version' => 1, 'accepted_at' => now()]);
        }

        return $user;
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
