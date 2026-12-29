<?php

namespace Tests\Feature;

use App\Services\ContentLocale;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\RefreshDatabaseState;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Services\CatalogFilterBackfill;
use Modules\Catalog\Services\CatalogFilterOptionCounts;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\TaxonomyMembership;
use Modules\Users\Models\User;
use RuntimeException;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

final class CatalogFilterBackfillTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    protected function beforeRefreshingDatabase(): void
    {
        RefreshDatabaseState::$migrated = false;
        RefreshDatabaseState::$inMemoryConnections = [];
    }

    protected function migrateDatabases(): void
    {
        $migrator = app('migrator');
        $migrations = $migrator->getMigrationFiles([...$migrator->paths(), database_path('migrations')]);
        unset($migrations['2026_12_16_000003_drop_legacy_catalog_filter_configuration']);
        $this->artisan('migrate:fresh', ['--path' => array_values($migrations), '--realpath' => true])->assertSuccessful();
    }

    protected function afterRefreshingDatabase(): void
    {
        $this->beforeApplicationDestroyed(static function () {
            RefreshDatabaseState::$migrated = false;
            RefreshDatabaseState::$inMemoryConnections = [];
        });
    }

    public function test_preflight_reports_dangling_product_and_unmapped_labels_without_writing(): void
    {
        $fixture = $this->fixture();
        $legacy = $fixture['legacy'];
        $legacy[0]['labels']['zz'] = 'Unmapped title';
        $legacy[0]['options'][0]['labels']['zz'] = 'Unmapped option';
        $legacy[0]['options'][0]['product_ids'][] = 99999;
        $this->configure($legacy);

        $backfill = new CatalogFilterBackfill;
        $report = $backfill->run(false);
        $this->assertSame('blocked', $report['status']);
        $this->assertSame(1, $report['products_without_model']);
        $this->assertSame([
            ['type' => 'missing_product', 'filter' => 'material', 'option' => 'ceramic', 'product_id' => 99999],
            ['type' => 'unmapped_locale', 'filter' => 'material', 'locale' => 'zz'],
            ['type' => 'unmapped_locale', 'filter' => 'material', 'option' => 'ceramic', 'locale' => 'zz'],
        ], $report['issues']);
        $this->assertSame($report, $backfill->run(true));
        $this->assertSame($report, $backfill->run(true, true));
        $this->assertDatabaseCount('catalog_filters', 0);
        $this->assertDatabaseHas('catalog_filter_revisions', ['version' => 0, 'legacy_checksum' => null, 'activated_at' => null]);
        $this->assertSame($legacy, json_decode(DB::table('catalog_filter_configuration')->value('filters'), true));
    }

    public function test_transferred_data_matches_legacy_and_counts_only_public_products_of_the_category(): void
    {
        $fixture = $this->fixture();
        $this->configure($fixture['legacy']);
        $backfill = new CatalogFilterBackfill;
        $before = DB::table('catalog_filter_configuration')->find(1);
        $this->assertSame('ready', $backfill->run(false)['status']);
        $this->artisan('catalog:backfill-filters', ['--apply' => true])->assertFailed();
        $this->assertDatabaseCount('catalog_filters', 0);

        $report = $backfill->run(true);
        $this->assertSame('transferred', $report['status']);
        $this->assertSame(1, $report['products_without_model']);
        $this->assertTrue($report['parity']);
        $this->assertSame([
            'definitions' => 4, 'options' => 3, 'translations' => 13,
            'product_option_pairs' => 6, 'section_settings' => 8, 'palette_settings' => 2,
        ], $report['legacy']);
        $this->assertSame($report['legacy'], $report['relational']);
        $this->assertSame(['size'], $report['generated_filters']);
        $this->assertEquals($before, DB::table('catalog_filter_configuration')->find(1));
        $this->assertSame('already_transferred', $backfill->run(true)['status']);
        $this->assertDatabaseHas('catalog_filter_revisions', ['version' => 7]);
        $material = DB::table('catalog_filters')->where('key', 'material')->value('id');
        $this->assertSame(['ceramic', 'cotton', 'steel'], DB::table('catalog_filter_options')->where('filter_id', $material)
            ->orderBy('position')->pluck('key')->all());
        $this->assertSame(['red', 'white'], DB::table('catalog_filter_palette')->orderBy('position')->pluck('color_key')->all());
        $this->assertDatabaseHas('catalog_filter_option_translations', ['locale' => 'fa', 'label' => 'سرامیک']);
        $this->assertDatabaseHas('catalog_category_filters', ['category_id' => $fixture['mugs'], 'filter_id' => $material]);
        $this->assertDatabaseHas('catalog_category_filters', ['category_id' => $fixture['shirts'], 'filter_id' => $material]);
        foreach (['selected', 'private', 'draft', 'without_model'] as $name) {
            $this->assertDatabaseHas('catalog_product_filter_options', ['product_id' => $fixture[$name], 'filter_id' => $material]);
        }

        $counts = new CatalogFilterOptionCounts;
        $locale = new ContentLocale('fa');
        // A qualifying product can occur multiple times in the base query without inflating the facet count.
        $base = ProductOffer::query($locale)->join('product_images as fixture_images', 'fixture_images.product_id', '=', 'products.id');
        foreach ([$fixture['selected'], $fixture['selected'], $fixture['private'], $fixture['draft'], $fixture['without_model']] as $index => $productId) {
            DB::table('product_images')->insert(['product_id' => $productId, 'url' => '/fixture/'.$index.'.jpg', 'position' => $index]);
        }
        $this->assertSame(['ceramic' => 1], $counts->forCategory($base, $fixture['mugs'], $material));
        $this->assertSame(['cotton' => 1], $counts->forCategory(ProductOffer::query($locale), $fixture['shirts'], $material));

        DB::table('catalog_filter_configuration')->where('id', 1)->update(['version' => 8]);
        $this->assertSame('legacy_changed', $backfill->run(true)['status']);
        $this->assertDatabaseHas('catalog_filter_revisions', ['version' => 7]);
        $this->assertSame('activated', $backfill->run(true, true)['status']);
        $this->getJson('/api/v1/collections/backfill-collection?filters[material]=ceramic')
            ->assertOk()->assertJsonPath('products.total', 1)->assertJsonPath('products.data.0.id', $fixture['selected']);
        $this->getJson('/api/v1/designers/backfill-owner/tags/backfill-tag?filters[material]=ceramic')
            ->assertOk()->assertJsonPath('products.total', 1)->assertJsonPath('products.data.0.id', $fixture['selected']);
    }

    public function test_option_association_must_reference_an_option_from_the_same_filter(): void
    {
        $fixture = $this->fixture();
        $this->configure($fixture['legacy']);
        (new CatalogFilterBackfill)->run(true);
        $this->expectException(QueryException::class);
        DB::table('catalog_product_filter_options')->insert([
            'product_id' => $fixture['selected'],
            'filter_id' => DB::table('catalog_filters')->where('key', 'color')->value('id'),
            'option_id' => DB::table('catalog_filter_options')->where('key', 'ceramic')->value('id'),
        ]);
    }

    public function test_activation_refreshes_stale_staging_and_keeps_api_writes_out_of_the_legacy_row(): void
    {
        $fixture = $this->fixture();
        $this->configure($fixture['legacy']);
        $backfill = new CatalogFilterBackfill;
        $this->assertSame('transferred', $backfill->run(true)['status']);
        $this->artisan('catalog:backfill-filters', ['--activate' => true])->assertFailed();
        $admin = User::query()->create([
            'first_name' => 'Filter', 'last_name' => 'Admin', 'email' => 'cutover-admin@example.test',
            'type' => User::TYPE_ADMIN, 'password' => 'unused', 'is_active' => true,
        ]);
        $admin->givePermissionTo('catalog.filters.manage');
        $this->actingAs($admin, 'api');
        $path = '/api/v1/admin/catalog/filters';
        $payload = ['version' => 7, 'filters' => $fixture['legacy']];
        $payload['filters'][0]['labels']['en'] = 'Material edited after staging';
        $this->getJson($path)->assertStatus(503);
        $this->putJson($path, $payload)->assertStatus(503);
        $this->configure($payload['filters'], 8);
        $snapshot = DB::table('catalog_filter_configuration')->find(1);
        $this->assertSame('activated', $backfill->run(true, true)['status']);
        $this->getJson($path)->assertOk()->assertJsonPath('version', 8)
            ->assertJsonPath('filters.0.labels.en', 'Material edited after staging');
        $this->getJson('/api/v1/designers/backfill-owner/tags/backfill-tag?filters[material]=ceramic')
            ->assertOk()->assertJsonPath('products.total', 1)->assertJsonPath('products.data.0.id', $fixture['selected']);
        $this->getJson('/api/v1/collections/backfill-collection?filters[material]=ceramic')
            ->assertOk()->assertJsonPath('products.total', 1);
        $this->getJson('/api/v1/designers/backfill-owner/collections/backfill-owner-collection?filters[material]=ceramic')
            ->assertOk()->assertJsonPath('products.total', 1);

        $this->putJson($path, $payload)->assertConflict();
        $payload['version'] = 8;
        $payload['filters'][0]['options'][0]['product_ids'] = [99999];
        $this->putJson($path, $payload)->assertUnprocessable()
            ->assertJsonValidationErrors('filters.0.options.0.product_ids.0');
        $payload['filters'][0]['options'][0]['product_ids'] = [$fixture['private']];
        array_pop($payload['filters'][0]['options']);
        $this->putJson($path, $payload)->assertOk()->assertJsonPath('version', 9)->assertJsonCount(2, 'filters.0.options');
        $steel = DB::table('catalog_filter_options')->where('key', 'steel')->first();
        $this->assertNotNull($steel->archived_at);
        $this->assertDatabaseHas('catalog_product_filter_options', ['option_id' => $steel->id, 'product_id' => $fixture['private']]);
        $this->assertEquals($snapshot, DB::table('catalog_filter_configuration')->find(1));
        $this->getJson('/api/v1/designers/backfill-owner/tags/backfill-tag?filters[material]=ceramic')
            ->assertOk()->assertJsonPath('products.total', 0);
        $this->assertSame('already_active', $backfill->run(true, true)['status']);

        $designer = User::query()->where('email', 'catalog-backfill@example.test')->firstOrFail();
        $designer->givePermissionTo('catalog.filters.manage');
        $this->actingAs($designer, 'api')->putJson($path, $payload)->assertForbidden();
    }

    public function test_numeric_and_boolean_storage_are_mutually_exclusive(): void
    {
        $fixture = $this->fixture();
        $filter = DB::table('catalog_filters')->insertGetId([
            'scope' => 'product', 'key' => 'weight', 'kind' => 'numeric_range', 'source' => 'manual', 'position' => 1,
        ]);
        DB::table('catalog_product_filter_values')->insert([
            'product_id' => $fixture['selected'], 'filter_id' => $filter, 'number_value' => '1.125',
        ]);
        $this->expectException(QueryException::class);
        DB::table('catalog_product_filter_values')->where('filter_id', $filter)->update(['bool_value' => true]);
    }

    public function test_cleanup_refuses_to_drop_transferred_data_when_a_backup_is_missing(): void
    {
        $fixture = $this->fixture();
        $this->configure($fixture['legacy']);
        $this->assertSame('activated', (new CatalogFilterBackfill)->run(true, true)['status']);
        $migration = require base_path('Modules/Catalog/Databases/Migrations/2026_12_16_000003_drop_legacy_catalog_filter_configuration.php');
        $backup = getenv('CATALOG_FILTER_BACKUP_PATH');
        putenv('CATALOG_FILTER_BACKUP_PATH');

        try {
            $migration->up();
            $this->fail('The cleanup accepted an absent backup.');
        } catch (RuntimeException $exception) {
            $this->assertStringContainsString('CATALOG_FILTER_BACKUP_PATH', $exception->getMessage());
            $this->assertTrue(Schema::hasTable('catalog_filter_configuration'));
            $this->assertDatabaseHas('catalog_filter_configuration', ['version' => 7]);
        } finally {
            putenv($backup === false ? 'CATALOG_FILTER_BACKUP_PATH' : 'CATALOG_FILTER_BACKUP_PATH='.$backup);
        }
    }

    private function fixture(): array
    {
        $designer = User::query()->create([
            'first_name' => 'Catalog', 'last_name' => 'Designer', 'email' => 'catalog-backfill@example.test',
            'type' => User::TYPE_DESIGNER, 'is_active' => true, 'password' => 'unused',
        ]);
        $designer->forceFill(['designer_status' => 'approved'])->save();
        DB::table('content_translations')->insert([
            'designer_id' => $designer->id, 'entity_type' => 'designer', 'locale' => 'fa', 'status' => 'published',
            'name' => 'Backfill Owner', 'slug' => 'backfill-owner',
        ]);
        [$mugs, $mugModel] = $this->category('mugs');
        [$shirts, $shirtModel] = $this->category('shirts');
        $selected = $this->product('selected-mug', $mugModel, $designer->id);
        $ordinary = $this->product('ordinary-mug', $mugModel, $designer->id);
        $private = $this->product('private-mug', $mugModel, $designer->id, visible: false);
        $draft = $this->product('draft-mug', $mugModel, $designer->id, status: 'draft');
        $withoutModel = $this->product('older-product', null, $designer->id);
        $shirt = $this->product('cotton-shirt', $shirtModel, $designer->id);
        foreach ([
            ['collection', null, 'backfill-collection'],
            ['collection', $designer->id, 'backfill-owner-collection'],
            ['tag', $designer->id, 'backfill-tag'],
        ] as [$type, $owner, $slug]) {
            $entry = CatalogTaxonomy::forType($type)->newQuery()->create(['designer_id' => $owner]);
            $entry->translations()->create(['locale' => 'fa', 'name' => 'Backfill', 'slug' => $slug, 'status' => 'published']);
            // A designer's collection is public only once it has been approved.
            if ($type === 'collection' && $owner) $entry->forceFill(['published_at' => now()])->save();
            TaxonomyMembership::sync($entry, [$ordinary, $selected, $private, $draft]);
        }

        return [
            'mugs' => $mugs, 'shirts' => $shirts, 'selected' => $selected, 'private' => $private,
            'draft' => $draft, 'without_model' => $withoutModel,
            'legacy' => [
                ['key' => 'material', 'source' => 'custom', 'labels' => ['fa' => 'جنس', 'en' => 'Material'],
                    'sections' => ['designer_tags', 'products', 'collections', 'designer_collections'],
                    'options' => [
                        ['key' => 'ceramic', 'labels' => ['fa' => 'سرامیک', 'en' => 'Ceramic'], 'product_ids' => [$withoutModel, $selected, $draft, $private]],
                        ['key' => 'cotton', 'labels' => ['fa' => 'نخی', 'en' => 'Cotton'], 'product_ids' => [$shirt]],
                        ['key' => 'steel', 'labels' => ['en' => 'Steel'], 'product_ids' => [$private]],
                    ]],
                ['key' => 'color', 'source' => 'color', 'labels' => ['fa' => 'رنگ', 'en' => 'Color'],
                    'sections' => ['collections', 'products'], 'options' => [], 'color_keys' => ['red', 'white']],
                ...json_decode(DB::table('catalog_filter_configuration')->value('filters'), true),
            ],
        ];
    }

    private function category(string $key): array
    {
        $category = DB::table('catalog_categories')->insertGetId(['name' => $key, 'slug' => $key]);
        DB::table('content_translations')->insert([
            'entity_type' => 'category', 'category_id' => $category, 'locale' => 'fa',
            'name' => $key, 'slug' => $key, 'status' => 'published',
        ]);
        $model = DB::table('product_models')->insertGetId(['category_id' => $category, 'name' => $key, 'slug' => $key]);

        return [$category, $model];
    }

    private function product(string $slug, ?int $model, int $designer, bool $visible = true, string $status = 'published'): int
    {
        $id = DB::table('products')->insertGetId([
            'name' => $slug, 'slug' => $slug, 'status' => $status, 'published_at' => now()->subDay(),
            'is_visible' => $visible, 'product_model_id' => $model, 'designer_id' => $designer,
        ]);
        $this->publishProductFixture($id);

        return $id;
    }

    private function configure(array $legacy, int $version = 7): void
    {
        DB::table('catalog_filter_configuration')->where('id', 1)->update([
            'version' => $version, 'filters' => json_encode($legacy, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
        ]);
    }
}
