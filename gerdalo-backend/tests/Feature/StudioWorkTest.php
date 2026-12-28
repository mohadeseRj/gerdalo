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

final class StudioWorkTest extends TestCase
{
    use RefreshDatabase, CreatesPanelAccounts;

    private const API = '/api/fa/v1/designer/works';
    private const ADMIN = '/api/v1/admin/studio-works';
    private User $admin;
    private User $owner;
    private array $draft;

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
            $id = $this->postJson($url, ['category_id' => $category->id, 'product_type' => 'mug', 'status' => 'published',
                'translations' => ['fa' => ['name' => $name, 'description' => 'For print']],
                'color_keys' => ['red'], 'size_keys' => ['m'], 'options' => [],
                'print_areas' => [['name' => 'Front', 'width_mm' => 100, 'height_mm' => 100, 'safe_margin_mm' => 0,
                    'pixel_width' => 600, 'pixel_height' => 600, 'guide_media_id' => null]],
                'combinations' => [['color_key' => 'red', 'size_key' => 'm', 'values' => [], 'price_toman' => 1000, 'stock' => 3, 'is_active' => true]],
                'media' => [['media_id' => $photo, 'color_key' => 'red', 'kind' => 'photo', 'is_default' => true]],
                'prices' => ['production' => [['from' => 1, 'amount' => 1000]], 'design' => [['from' => 1, 'amount' => 500]],
                    'platform' => [['from' => 1, 'amount' => 100]], 'packaging' => [['from' => 1, 'amount' => 20]],
                    'factor' => 100, 'include_print' => false, 'rate' => 0, 'additions' => []],
            ])->assertCreated()->json('id');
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

    private function submit(array $draft): void
    {
        $this->actingAs($this->owner, 'api');
        $response = $draft['revision'] ? $this->putJson(self::API.'/1', $draft)->assertOk()
            : $this->postJson(self::API, $draft)->assertCreated();
        $this->postJson(self::API.'/1/submit', ['revision' => $response->json('revision')])->assertOk();
    }

    public function test_response_estimate_uses_tehran_calendar_and_submission_date(): void
    {
        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-03-19 12:00:00', 'Asia/Tehran'));
        DB::table('designer_terms_versions')->where('version', 1)->update(['effective_at' => now()->subDay()]);
        $this->getJson(self::API.'/options')->assertOk()->assertJsonPath('response_estimate.days', 2)
            ->assertJsonPath('response_estimate.date', '2026-03-22');
        $settings = \App\Services\MarketplaceSettings::read()['values'];
        $settings['holidays'] = ['2026-03-21'];
        $settings['design_review_days'] = 3;
        DB::table('marketplace_settings')->where('id', 1)->update(['values' => json_encode($settings)]);
        $this->getJson(self::API.'/options')->assertOk()->assertJsonPath('response_estimate.date', '2026-03-24');
        $this->postJson(self::API, $this->draft)->assertCreated();
        $this->postJson(self::API.'/1/submit', ['revision' => 1])->assertOk()
            ->assertJsonPath('response_estimate.days', 3)->assertJsonPath('response_estimate.date', '2026-03-24');
        $this->travel(1)->days();
        $this->getJson(self::API)->assertOk()->assertJsonPath('items.data.0.response_estimate.date', '2026-03-24');
        $this->getJson(self::API.'/options?work=1')->assertOk()->assertJsonPath('response_estimate.date', '2026-03-24');
        $this->postJson(self::API.'/1/withdraw', ['revision' => 2])->assertOk();
        $this->getJson(self::API)->assertOk()->assertJsonPath('items.data.0.response_estimate', null);
    }

    public function test_brand_activation_requires_explicit_terms_and_creates_one_account(): void
    {
        $this->actingAs($this->admin, 'api');
        $path = self::ADMIN.'/brand';
        $this->getJson($path.'/options')->assertForbidden();
        $this->postJson($path.'/activate', ['version' => 1])->assertUnprocessable();
        $this->postJson($path.'/activate', ['version' => 1, 'accept' => true])->assertNoContent();
        $this->postJson($path.'/activate', ['version' => 1, 'accept' => true])->assertNoContent();
        $this->assertSame(1, User::where('position', 'studio-brand')->count());
        $this->getJson($path.'/options')->assertOk()->assertJsonPath('terms', true);
        $this->postJson($path, $this->draft)->assertNotFound();
        $file = $this->post($path.'/upload', ['product_type' => 'mug', 'file' => UploadedFile::fake()->image('brand.png', 600, 600)],
            ['Accept' => 'application/json'])->assertCreated()->json('data.id');
        $this->postJson($path, ['file' => $file] + $this->draft)->assertCreated();
        $this->postJson($path.'/1/submit', ['revision' => 1])->assertOk()->assertJsonPath('status', 'pending_review');
    }

    public function test_partner_acceptance_and_owner_only_submission(): void
    {
        $partner = $this->panelAccount(acceptedTerms: true);
        DB::table('content_translations')->insert(['entity_type' => 'designer', 'designer_id' => $partner->id,
            'locale' => 'fa', 'name' => 'Artist', 'slug' => 'artist', 'status' => 'published', 'published_at' => now()]);
        $draft = $this->draft + ['partners' => [['id' => $partner->id, 'weight' => 2500]]];
        $this->postJson(self::API, $draft)->assertCreated();
        $this->postJson(self::API.'/1/submit', ['revision' => 1])->assertUnprocessable();
        $this->actingAs($partner, 'api')->putJson(self::API.'/1', ['revision' => 1] + $draft)->assertNotFound();
        $this->postJson(self::API.'/1/accept', ['revision' => 1])->assertOk();
        $this->actingAs($this->owner, 'api')->postJson(self::API.'/1/submit', ['revision' => 2])->assertOk();
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', ['revision' => 3, 'decision' => 'approve'])->assertOk();
        $this->actingAs($partner, 'api')->getJson(self::API)->assertOk()->assertJsonPath('invites.0.earnings.0.amount', 125);
    }

    public function test_stopped_work_needs_review_and_new_personalization_needs_approval(): void
    {
        $this->submit($this->draft);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', ['revision' => 2, 'decision' => 'approve'])->assertOk();
        $this->postJson(self::ADMIN.'/1/control', ['revision' => 3, 'action' => 'stop', 'reason' => 'Review rights'])->assertOk();
        $this->assertSame(0, ProductOffer::visibleProducts()->count());
        $this->actingAs($this->owner, 'api')->postJson(self::API.'/1/publish', ['revision' => 4])->assertConflict();
        $this->submit(['revision' => 4, 'custom' => false] + $this->draft);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', ['revision' => 6, 'decision' => 'approve'])->assertOk();
        $this->assertSame(2, ProductOffer::visibleProducts()->count());
        $this->submit(['revision' => 7] + $this->draft);
        $this->getJson('/api/v1/studio-gallery')->assertJsonCount(0);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', ['revision' => 9, 'decision' => 'approve'])->assertOk();
        $this->getJson('/api/v1/studio-gallery')->assertJsonCount(2);
    }

    public function test_low_quality_and_invalid_special_factor_are_blocked(): void
    {
        $this->postJson(self::API, ['factor' => 301] + $this->draft)->assertUnprocessable();
        DB::table('design_versions')->where('id', $this->draft['file'])->update(['width' => 100, 'height' => 100]);
        $this->getJson(self::API.'/options?file='.$this->draft['file'])->assertOk()->assertJsonPath('models.0.reason', 'quality');
        $this->postJson(self::API, $this->draft)->assertCreated();
        $this->postJson(self::API.'/1/submit', ['revision' => 1])->assertUnprocessable();
    }

    public function test_publication_creates_each_model_and_disabling_customization_keeps_products(): void
    {
        $this->submit($this->draft);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', ['revision' => 2, 'decision' => 'approve'])->assertOk();
        $this->assertSame(2, ProductOffer::visibleProducts()->count());
        $this->getJson('/api/v1/catalog-listing?type=design&style=1&topic=3')->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.name', 'Art');
        $this->getJson('/api/v1/catalog-listing?type=raw&color=red&size=m')->assertOk()->assertJsonPath('total', 2);
        $this->getJson('/api/v1/studio-gallery')->assertJsonCount(2);
        $this->actingAs($this->owner, 'api')->putJson(self::API.'/1', ['revision' => 3, 'custom' => false, 'factor' => 120] + $this->draft)
            ->assertOk()->assertJsonPath('status', 'published');
        $this->getJson('/api/v1/studio-gallery')->assertJsonCount(0);
        $this->assertSame(2, ProductOffer::visibleProducts()->count());
        $this->assertSame(120, Product::first()->design_factor);
        $this->assertDatabaseHas('catalog_price_cards', ['unit' => 1720]);
    }

    public function test_partial_review_preserves_live_model_until_changes_are_approved(): void
    {
        $this->submit($this->draft);
        $last = array_key_last($this->draft['models']);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', ['revision' => 2, 'decision' => 'partial',
            'issues' => [$last => 'Adjust placement']])->assertOk()->assertJsonPath('work.status', 'rejected');
        $this->assertSame(1, ProductOffer::visibleProducts()->count());
        $draft = ['revision' => 3] + $this->draft;
        $draft['models'][$last]['scale'] = 80;
        $this->submit($draft);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', ['revision' => 5, 'decision' => 'approve'])->assertOk();
        $this->assertSame(2, ProductOffer::visibleProducts()->count());
        $this->assertSame(1, Product::first()->version);
        $this->submit(['revision' => 6, 'name' => 'New title'] + $draft);
        $this->assertStringStartsWith('Art', Product::first()->name);
        $this->assertSame(2, ProductOffer::visibleProducts()->count());
    }
}
