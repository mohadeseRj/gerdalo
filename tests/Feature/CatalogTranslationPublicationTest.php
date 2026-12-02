<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
use Modules\Log\Models\LogEntry;
use Modules\Users\Models\User;
use Tests\TestCase;

class CatalogTranslationPublicationTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/v1/admin/catalog/';

    private function admin(array $permissions): User
    {
        $this->seed(RolesAndPermissionsSeeder::class);
        $actor = User::create([
            'identifier' => uniqid('publisher'), 'email' => uniqid().'@example.test', 'first_name' => 'Catalog',
            'last_name' => 'Editor', 'password' => bcrypt('test'), 'type' => 'admin', 'user_type' => 'Admin', 'is_active' => true,
        ]);
        $actor->givePermissionTo($permissions);
        $this->actingAs($actor, 'api');

        return $actor;
    }

    private function productData(): array
    {
        return [
            'category_id' => DB::table('catalog_categories')->insertGetId(['name' => 'Category', 'slug' => 'category']),
            'base_price_toman' => 100, 'discount_percent' => 0, 'status' => 'published',
            'translations' => ['fa' => ['description' => 'Draft notes'], 'en' => ['name' => 'English', 'slug' => 'same']],
        ];
    }

    public function test_product_reports_missing_fields_and_requires_separate_publish_permission(): void
    {
        $actor = $this->admin(['catalog.products.create', 'catalog.products.update', 'catalog.products.view']);
        $data = $this->productData();
        $published = $data;
        $published['translations']['en']['status'] = 'published';
        $this->postJson(self::API.'products', $published)->assertForbidden();
        $this->assertDatabaseCount('products', 0);
        $created = $this->postJson(self::API.'products', $data, ['Accept-Language' => 'fa'])->assertCreated()
            ->assertJsonPath('translations.en.status', 'draft')
            ->assertJsonPath('translation_completeness.fa', ['name', 'slug']);
        $id = $created->json('id');
        $url = self::API."products/$id/translations/en/publication";
        $this->patchJson($url, ['status' => 'published', 'version' => 1])->assertForbidden();
        $this->putJson(self::API."products/$id", $published + ['version' => 1])->assertForbidden();

        $model = $created->json('product_model_id');
        $variant = DB::table('catalog_variants')->insertGetId([
            'product_model_id' => $model, 'sku' => 'blue-medium', 'price_toman' => 100, 'stock' => 3, 'color' => 'blue', 'size' => 'M',
        ]);
        $actor->givePermissionTo('catalog.products.publish');
        $this->getJson(self::API."products/$id")->assertOk()
            ->assertJsonPath('product.translation_completeness.en', ["variants.$variant.color", "variants.$variant.size"]);
        $this->getJson(self::API.'products?translation_locale=en&translation_status=incomplete')->assertOk()->assertJsonPath('products.total', 1);
        $this->patchJson($url, ['status' => 'published', 'version' => 1])->assertUnprocessable()
            ->assertJsonValidationErrors(["translations.en.variants.$variant.color", "translations.en.variants.$variant.size"]);
        DB::table('content_translations')->insert([
            'entity_type' => 'variant', 'variant_id' => $variant, 'locale' => 'en',
            'status' => 'published', 'color' => 'Blue', 'size' => 'Medium',
        ]);
        $this->patchJson($url, ['status' => 'published', 'version' => 1])->assertOk()
            ->assertJsonPath('version', 2)->assertJsonPath('missing', []);
        $this->putJson(self::API."products/$id", $data + ['version' => 1])->assertConflict();
        $this->getJson('/api/v1/products/same?locale=en')->assertOk()->assertJsonPath('available_locales', ['en']);
        $this->getJson('/api/v1/products/same?locale=fa')->assertNotFound();
        $this->getJson(self::API.'products?translation_locale=en&translation_status=published')->assertOk()->assertJsonPath('products.total', 1);

        $this->patchJson($url, ['status' => 'draft', 'version' => 2])->assertOk()->assertJsonPath('version', 3);
        $this->getJson('/api/v1/products/same?locale=en')->assertNotFound();
        $entries = LogEntry::where('category', 'catalog')->orderBy('id')->get();
        $this->assertSame(['translation.published', 'translation.unpublished'], $entries->pluck('action')->all());
        $this->assertSame($actor->id, $entries[0]->actor_id);
        $this->assertSame('en', $entries[0]->meta['locale']);
        $this->assertSame('draft', $entries[0]->meta['before']['status']);
        $this->assertSame('published', $entries[0]->meta['after']['status']);
        $this->assertSame('draft', $entries[1]->meta['after']['status']);
    }

    public function test_category_bulk_is_atomic_per_item_with_precise_partial_results(): void
    {
        $this->admin(['catalog.categories.create', 'catalog.categories.update', 'catalog.categories.view', 'catalog.categories.publish']);
        $path = self::API.'categories';
        $first = $this->postJson($path, ['translations' => ['en' => ['name' => 'English', 'slug' => 'same']]])
            ->assertCreated()->json('id');
        $second = $this->postJson($path, ['translations' => ['fa' => ['name' => 'Persian', 'slug' => 'same']]])
            ->assertCreated()->json('id');
        $third = $this->postJson($path, ['translations' => ['en' => ['name' => 'Third', 'slug' => 'third']]])
            ->assertCreated()->json('id');
        $bulkPath = "$path/translation-publication";
        $bulk = $this->postJson($bulkPath, ['locale' => 'en', 'status' => 'published', 'items' => [
            ['id' => $first, 'version' => 1], ['id' => $second, 'version' => 1],
            ['id' => $third, 'version' => 9], ['id' => 123456, 'version' => 1],
        ]])->assertOk()->assertJsonPath('results.0.ok', true)->assertJsonPath('results.0.version', 2)
            ->assertJsonPath('results.1.status', 422)->assertJsonPath('results.2.status', 409)->assertJsonPath('results.3.status', 404);
        $this->assertSame(['translations.en.name', 'translations.en.slug'], array_keys($bulk->json('results.1.errors')));
        $this->getJson('/api/v1/categories/same?locale=en')->assertOk()->assertJsonPath('id', $first);
        $this->assertSame(1, LogEntry::where('category', 'catalog')->count());
        $this->postJson($bulkPath, ['locale' => 'en', 'status' => 'draft', 'items' => [['id' => $first, 'version' => 2]]])
            ->assertOk()->assertJsonPath('results.0.ok', true);
        $this->putJson("$path/$first", ['version' => 2, 'translations' => ['en' => ['name' => 'Stale']]])->assertConflict();
        $this->getJson('/api/v1/categories/same?locale=en')->assertNotFound();
    }

    public function test_save_validates_each_language_and_audits_scheduled_changes(): void
    {
        $this->admin(['catalog.products.create', 'catalog.products.publish', 'catalog.products.update']);
        $data = $this->productData();
        $invalid = $data;
        $invalid['translations'] = ['en' => ['status' => 'published']];
        $this->postJson(self::API.'products', $invalid)->assertUnprocessable()
            ->assertJsonValidationErrors(['translations', 'translations.en.name', 'translations.en.slug']);
        $data['translations']['en'] += ['status' => 'published', 'published_at' => '2099-01-01T10:00:00+03:30'];
        $id = $this->postJson(self::API.'products', $data)->assertCreated()
            ->assertJsonPath('translations.en.published_at', '2099-01-01 06:30:00')->json('id');
        $this->getJson('/api/v1/products/same?locale=en')->assertNotFound();
        $data['translations']['en']['published_at'] = null;
        $this->putJson(self::API."products/$id", $data + ['version' => 1])->assertOk();
        $this->getJson('/api/v1/products/same?locale=en')->assertOk();
        $this->assertSame(['translation.published', 'translation.rescheduled'],
            LogEntry::where('subject_id', $id)->where('category', 'catalog')->orderBy('id')->pluck('action')->all());
    }
}
