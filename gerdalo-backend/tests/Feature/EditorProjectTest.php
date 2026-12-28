<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Catalog\Services\EditorProjects;
use Modules\Users\Models\User;
use Tests\TestCase;

final class EditorProjectTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/v1/editor-projects';

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('catalog_print_files');
    }

    private function buyer(): User
    {
        return User::create(['first_name' => 'Buyer', 'last_name' => 'Fixture', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
    }

    private function project(): string
    {
        $id = $this->postJson(self::API, ['name' => 'طرح'])->assertOk()->json('id');
        return self::API.'/'.$id;
    }

    private function image(string $url, int $size = 300): array
    {
        $file = UploadedFile::fake()->image('photo.png', $size, $size);
        $bytes = file_get_contents($file->getRealPath());
        $asset = hash('sha256', $bytes);
        $this->call('PUT', "$url/assets/$asset", [], [], [], ['CONTENT_TYPE' => 'application/octet-stream',
            'HTTP_X_EDITOR_KEY' => str_repeat('a', 64)], $bytes)->assertNoContent();
        return ['id' => (string) Str::uuid(), 'asset' => $asset, 'name' => 'photo', 'kind' => 'image',
            'x' => .5, 'y' => .5, 'width' => 1, 'height' => 1, 'angle' => 0];
    }

    public function test_print_uses_physical_dimensions_and_rejects_low_quality(): void
    {
        $this->actingAs($this->buyer(), 'api');
        $category = \Modules\Catalog\Models\Category::create(['name' => 'T-shirt', 'slug' => 'shirt', 'is_active' => true]);
        $model = \Modules\Catalog\Models\ProductModel::create(['category_id' => $category->id, 'name' => 'Shirt', 'slug' => 'blue']);
        $model->forceFill(['raw_status' => 'published', 'raw_version' => 1])->save();
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => 'blue',
            'price_toman' => 120000, 'stock' => 3, 'selection_enabled' => true]);
        DB::table('catalog_model_print_areas')->insert(['product_model_id' => $model->id, 'position' => 0,
            'name' => 'Front', 'width_mm' => 100, 'height_mm' => 100, 'pixel_width' => 600, 'pixel_height' => 600, 'safe_margin_mm' => 0]);
        $url = $this->project();
        $layer = $this->image($url, 600);
        $layer['width'] = .5;
        $layer['height'] = .5;
        $snapshot = ['current' => 0, 'area' => 0, 'files' => [], 'items' => [
            ['slug' => 'blue', 'variant' => $variant, 'pages' => [[$layer]]],
        ]];
        $this->putJson($url, ['revision' => 0, 'snapshot' => $snapshot])->assertOk();
        $this->postJson("$url/print", ['revision' => 1])->assertOk()->assertJsonPath('0.width_cm', 10)
            ->assertJsonPath('0.layers.0.width_cm', 5);
        $this->get("$url/print/0/0")->assertOk();
        $png = Storage::disk('catalog_print_files')->get('projects/'.basename($url).'/print/1/0-0.png');
        $image = imagecreatefromstring($png);
        $this->assertSame(600, imagesx($image));
        $this->assertSame(600, imagesy($image));
        $this->assertSame(127, imagecolorat($image, 10, 10) >> 24);
        $this->assertSame(0, imagecolorat($image, 300, 300) >> 24);
        $this->assertSame(6000, unpack('N', substr($png, strpos($png, 'pHYs') + 4, 4))[1]);
        $snapshot['items'][0]['approved'] = true;
        $this->putJson($url, ['revision' => 1, 'snapshot' => $snapshot])->assertOk()->assertJsonPath('printed', true);
        $this->get("$url/print/0/0")->assertOk();
        $snapshot['items'][0]['pages'][0][0] = $this->image($url, 100);
        $this->putJson($url, ['revision' => 2, 'snapshot' => $snapshot])->assertOk()->assertJsonPath('snapshot.items.0.approved', false);
        $this->get("$url/print/0/0")->assertNotFound();
        $this->postJson("$url/print", ['revision' => 3])->assertUnprocessable();
    }

    public function test_guest_claim_conflicts_limit_and_expiration(): void
    {
        $this->withHeader('X-Editor-Key', str_repeat('a', 64));
        $url = $this->project();
        $layer = $this->image($url);
        $snapshot = ['current' => 0, 'area' => 0, 'files' => [], 'items' => [
            ['sample' => 'mug', 'variant' => 0, 'pages' => [[$layer]]],
            ['sample' => 'tshirt', 'variant' => 0, 'pages' => [[array_merge($layer, [
                'id' => (string) Str::uuid(), 'kind' => 'text', 'text' => 'سلام ۱۲ Hello', 'font' => 'vazir', 'arc' => 95,
            ])]]],
        ]];
        $this->putJson($url, ['revision' => 0, 'snapshot' => $snapshot])->assertOk()->assertJsonPath('revision', 1);
        $this->putJson($url, ['revision' => 0, 'snapshot' => $snapshot])->assertConflict();
        $this->withHeader('X-Editor-Key', str_repeat('b', 64))->getJson($url)->assertNotFound();
        $buyer = $this->buyer();
        $this->actingAs($buyer, 'api');
        for ($i = 0; $i < 5; $i++) $last = $this->project();
        $this->withHeader('X-Editor-Key', str_repeat('a', 64))->postJson("$url/claim")->assertConflict();
        $this->getJson($url)->assertOk()->assertJsonPath('guest', true);
        $this->deleteJson($last, ['revision' => 0])->assertNoContent();
        $this->postJson("$url/claim")->assertOk()->assertJsonPath('guest', false);
        $this->getJson(self::API)->assertJsonCount(5);
        $this->actingAs($this->buyer(), 'api')->getJson($url)->assertNotFound();
        $this->actingAs($buyer, 'api');
        $this->travel(4)->days();
        EditorProjects::expire();
        $this->assertDatabaseCount('notifications', 5);
        $snapshot['items'][0]['pages'][0][0]['x'] = .6;
        $this->putJson($url, ['revision' => 1, 'snapshot' => $snapshot])->assertOk()->assertJsonPath('revision', 2);
        $this->assertDatabaseCount('notifications', 4);
        $this->travel(1)->days();
        EditorProjects::expire();
        $this->getJson(self::API)->assertJsonCount(1);
        $this->travel(4)->days();
        EditorProjects::expire();
        $this->getJson($url)->assertNotFound();
        Storage::disk('catalog_print_files')->assertMissing('projects/'.basename($url).'/assets/'.$layer['asset']);
    }
}
