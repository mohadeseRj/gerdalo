<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\DesignFiles;
use Modules\Catalog\Services\ProductOffer;
use Modules\Users\Models\User;
use Tests\Support\CreatesPanelAccounts;
use Tests\TestCase;

/** A studio designer with two printable models and one uploaded design. */
abstract class StudioWorkFixture extends TestCase
{
    use RefreshDatabase, CreatesPanelAccounts;

    protected const API = '/api/fa/v1/designer/works';
    protected const ADMIN = '/api/v1/admin/studio-works';
    protected User $admin;
    protected User $owner;
    protected array $draft;
    protected array $rawInputs;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Storage::fake(DesignFiles::DISK);
        $this->admin = $this->panelAccount(['type' => 'admin'], null);
        $this->admin->givePermissionTo(['catalog.products.create', 'catalog.products.view', 'catalog.products.update', 'catalog.products.publish',
            'catalog.images.manage', 'catalog.images.view', 'catalog.variants.manage', 'catalog.inventory.adjust',
            'designers.designs.view', 'designers.designs.approve', 'designers.designs.reject']);
        $this->actingAs($this->admin, 'api');
        $category = Category::create(['name' => 'Mugs', 'slug' => 'mugs']);
        DB::table('designer_product_types')->insert(['product_type' => 'mug', 'min_width' => 80, 'min_height' => 80,
            'max_pixels' => 1000000, 'max_bytes' => 500000, 'share_min_toman' => 0, 'share_max_toman' => 10000]);
        $models = [];
        foreach (['One', 'Two'] as $name) {
            $url = '/api/v1/admin/catalog/raw-products';
            $photo = $this->post($url.'/media', ['kind' => 'photo', 'file' => UploadedFile::fake()->image("$name.png", 100, 100)],
                ['Accept' => 'application/json'])->assertCreated()->json('id');
            $input = ['category_id' => $category->id, 'product_type' => 'mug', 'status' => 'published',
                'translations' => ['fa' => ['name' => $name, 'description' => 'For print']],
                'color_keys' => ['red'], 'size_keys' => ['m'], 'options' => [],
                'print_areas' => [['name' => 'Front', 'width_mm' => 100, 'height_mm' => 100, 'safe_margin_mm' => 0,
                    'pixel_width' => 600, 'pixel_height' => 600, 'guide_media_id' => null]],
                'combinations' => [['color_key' => 'red', 'size_key' => 'm', 'values' => [], 'price_toman' => 1000, 'stock' => 3, 'is_active' => true]],
                'media' => [['media_id' => $photo, 'color_key' => 'red', 'kind' => 'photo', 'is_default' => true]],
                'prices' => ['production' => [['from' => 1, 'amount' => 1000]], 'design' => [['from' => 1, 'amount' => 500]],
                    'platform' => [['from' => 1, 'amount' => 100]], 'packaging' => [['from' => 1, 'amount' => 20]],
                    'factor' => 100, 'include_print' => false, 'rate' => 0, 'additions' => []],
            ];
            $id = $this->postJson($url, $input)->assertCreated()->json('id');
            $this->rawInputs[$id] = $input;
            $models[$id] = ['colors' => ['red'], 'cover' => 'red', 'scale' => 100, 'x' => 50, 'y' => 50];
        }
        $this->owner = $this->panelAccount(acceptedTerms: true);
        $this->actingAs($this->owner, 'api');
        $file = $this->post('/api/fa/v1/designer/designs', ['product_type' => 'mug', 'submit_for_review' => 0,
            'file' => UploadedFile::fake()->image('art.png', 600, 600)], ['Accept' => 'application/json'])->assertCreated()->json('data.id');
        $this->draft = ['revision' => 0, 'name' => 'Art', 'file' => $file, 'style' => 1, 'topic' => 3,
            'models' => $models, 'step' => 4, 'factor' => 100, 'auto' => true, 'rights' => true, 'matches' => true,
            'custom' => true, 'allowed' => array_keys($models)];
    }

    protected function submit(array $draft): void
    {
        $this->actingAs($this->owner, 'api');
        $response = $draft['revision'] ? $this->putJson(self::API.'/1', $draft)->assertOk()
            : $this->postJson(self::API, $draft)->assertCreated();
        $this->postJson(self::API.'/1/submit', ['revision' => $response->json('revision')])->assertOk();
    }
}
