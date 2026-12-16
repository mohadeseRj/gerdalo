<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Services\CatalogColorPalette;
use Modules\Catalog\Services\CatalogFilterBackfill;
use Modules\Catalog\Services\TaxonomyMembership;
use Modules\Log\Models\LogEntry;
use Modules\Users\Models\User;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

final class CatalogFilterConfigurationTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const ADMIN = '/api/v1/admin/catalog/filters';

    public static function storageModes(): array
    {
        return ['legacy' => [false], 'relational' => [true]];
    }

    #[DataProvider('storageModes')]
    public function test_admin_configures_a_custom_filter_for_selected_sections(bool $relational): void
    {
        $this->useStorage($relational);
        $this->getJson(self::ADMIN)->assertUnauthorized();
        $this->getJson('/api/v1/catalog-filters?section=products&locale=en')
            ->assertOk()->assertJsonPath('0.key', 'type')->assertJsonPath('1.key', 'category_id');

        $admin = $this->admin();
        $this->actingAs($admin, 'api')->getJson(self::ADMIN)->assertForbidden();
        $admin->givePermissionTo('catalog.filters.manage');

        $member = $this->product('selected');
        $excluded = $this->product('ordinary');
        $private = $this->product('draft', 'draft');
        $entry = CatalogTaxonomy::forType('collection')->newQuery()->create();
        $entry->translations()->create(['locale' => 'fa', 'name' => 'Collection', 'slug' => 'selected', 'status' => 'published']);
        TaxonomyMembership::sync($entry, [$excluded, $member, $private]);

        $current = $this->getJson(self::ADMIN)->assertOk()->json();
        $filter = [
            'key' => 'material', 'source' => 'custom', 'labels' => ['fa' => 'جنس', 'en' => 'Material'],
            'sections' => ['collections'],
            'options' => [['key' => 'ceramic', 'labels' => ['fa' => 'سرامیک', 'en' => 'Ceramic'], 'product_ids' => [$member, $private]]],
        ];
        $payload = ['version' => $current['version'], 'filters' => [$filter, ...$current['filters']]];

        $this->getJson(self::ADMIN.'/products?q=ordinary')->assertOk()->assertJsonPath('data.0.id', $excluded);
        $this->putJson(self::ADMIN, $payload)->assertOk()->assertJsonPath('version', $current['version'] + 1);
        $this->putJson(self::ADMIN, $payload)->assertConflict();
        $this->assertSame(1, LogEntry::query()->where('action', 'filters.update')->count());

        $this->getJson('/api/v1/catalog-filters?section=collections&locale=en')->assertExactJson([[
            'key' => 'material', 'source' => 'custom', 'label' => 'Material', 'control' => 'select',
            'options' => [['value' => 'ceramic', 'label' => 'Ceramic']],
        ]]);
        $this->getJson('/api/v1/catalog-filters?section=collections&locale=fa')
            ->assertJsonPath('0.label', 'جنس')->assertJsonPath('0.options.0.label', 'سرامیک');
        $this->getJson('/api/v1/catalog-filters?section=designer_tags')->assertExactJson([]);
        $this->getJson('/api/v1/collections/selected?filters[material]=ceramic')
            ->assertOk()->assertJsonPath('products.total', 1)->assertJsonPath('products.data.0.id', $member);
        $this->getJson('/api/v1/products?filters[material]=ceramic')->assertOk()->assertJsonPath('total', 2);

        $payload['version']++;
        $payload['filters'][0]['sections'][] = 'products';
        $this->putJson(self::ADMIN, $payload)->assertOk();
        $this->getJson('/api/v1/products?filters[material]=ceramic')->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $member);
        $this->getJson('/api/v1/products?filters[material]=ceramic&filters[type]=invalid')
            ->assertOk()->assertJsonPath('total', 0);
        $this->getJson('/api/v1/products?filters[material][]=ceramic')->assertUnprocessable();

        $payload['version']++;
        $payload['filters'][0]['source'] = 'products.id';
        $this->putJson(self::ADMIN, $payload)->assertUnprocessable()->assertJsonValidationErrors('filters.0.source');
    }

    #[DataProvider('storageModes')]
    public function test_builtin_source_ignores_empty_options_left_from_custom_editor(bool $relational): void
    {
        $this->useStorage($relational);
        $admin = $this->admin();
        $admin->givePermissionTo('catalog.filters.manage');
        $this->actingAs($admin, 'api');
        $settings = $this->getJson(self::ADMIN)->assertOk()->json();
        $definition = [
            'key' => 'stock-status', 'source' => 'availability', 'labels' => ['fa' => 'موجودی', 'en' => 'Stock status'],
            'sections' => ['products'],
            'options' => [['key' => 'unused', 'labels' => ['fa' => '', 'en' => ''], 'product_ids' => []]],
        ];

        $this->putJson(self::ADMIN, [
            'version' => $settings['version'], 'filters' => [...$settings['filters'], $definition],
        ])->assertOk()->assertJsonPath('filters.2.options', []);
    }

    #[DataProvider('storageModes')]
    public function test_filter_and_option_each_need_only_one_translated_label(bool $relational): void
    {
        $this->useStorage($relational);
        $admin = $this->admin();
        $admin->givePermissionTo('catalog.filters.manage');
        $this->actingAs($admin, 'api');
        $settings = $this->getJson(self::ADMIN)->assertOk()->json();
        $payload = [
            'version' => $settings['version'],
            'filters' => [[
                'key' => 'material', 'source' => 'custom', 'labels' => ['fa' => 'جنس', 'en' => ''],
                'sections' => ['collections'],
                'options' => [['key' => 'ceramic', 'labels' => ['en' => 'Ceramic'], 'product_ids' => []]],
            ]],
        ];

        $this->putJson(self::ADMIN, $payload)->assertOk()->assertJsonPath('version', $settings['version'] + 1);
        $this->getJson('/api/v1/catalog-filters?section=collections&locale=en')->assertOk()->assertJsonPath('0.label', 'جنس');
        $this->getJson('/api/v1/catalog-filters?section=collections&locale=fa')->assertOk()->assertJsonPath('0.options.0.label', 'Ceramic');

        $payload['version']++;
        $payload['filters'][0]['labels'] = ['en' => ' ', 'fa' => ''];
        $payload['filters'][0]['options'][0]['labels'] = ['en' => '', 'fa' => ''];
        $this->putJson(self::ADMIN, $payload)->assertUnprocessable()
            ->assertJsonValidationErrors(['filters.0.labels.fa', 'filters.0.options.0.labels.en']);
    }

    #[DataProvider('storageModes')]
    public function test_color_filter_lists_public_variant_swatches_and_matches_the_selected_color(bool $relational): void
    {
        $this->useStorage($relational);
        $admin = $this->admin();
        $admin->givePermissionTo('catalog.filters.manage');
        $this->actingAs($admin, 'api');
        $settings = $this->getJson(self::ADMIN)->assertOk()->json();
        $this->putJson(self::ADMIN, [
            'version' => $settings['version'],
            'filters' => [
                [
                    'key' => 'color', 'source' => 'color', 'labels' => ['fa' => 'رنگ', 'en' => 'Color'],
                    'sections' => ['products', 'collections'], 'options' => [],
                ],
                [
                    'key' => 'size', 'source' => 'size', 'labels' => ['en' => 'Size'],
                    'sections' => ['products'], 'options' => [],
                ],
            ],
        ])->assertOk();
        $category = DB::table('catalog_categories')->insertGetId(['name' => 'Color fixture', 'slug' => 'colors']);
        $blue = $this->product('blue-product');
        $red = $this->product('red-product');
        $private = $this->product('private-product', 'draft');
        $this->addColorVariant($category, $blue, [
            ['fa' => ' آبی ', 'en' => '#224488', 'size' => 'S'],
            ['fa' => 'آبی', 'en' => '#224488', 'size' => 'S'],
            ['fa' => 'بنفش', 'en' => 'Purple', 'is_active' => false],
            ['fa' => 'زرد', 'en' => 'Yellow', 'selection_enabled' => false],
        ]);
        $this->addColorVariant($category, $red, [['fa' => 'قرمز', 'en' => 'Red', 'stock' => 0, 'size' => 'M']]);
        $this->addColorVariant($category, $private, [['fa' => 'سبز', 'en' => 'Green']]);

        $this->getJson('/api/v1/catalog-filters?section=products&locale=fa')->assertOk()
            ->assertJsonPath('0.control', 'swatches')
            ->assertJsonCount(count(CatalogColorPalette::keys()), '0.options')
            ->assertJsonFragment(['value' => 'palette:blue', 'label' => 'آبی', 'swatch' => '#224488'])
            ->assertJsonFragment(['value' => 'palette:red', 'label' => 'قرمز', 'swatch' => 'Red']);
        $this->getJson('/api/v1/products?locale=fa&'.http_build_query(['filters' => ['color' => 'آبی']]))
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $blue);
        $this->getJson('/api/v1/products?locale=fa&'.http_build_query(['filters' => ['color' => 'قرمز']]))
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $red);
        $this->getJson('/api/v1/products?locale=en&'.http_build_query(['filters' => ['color' => 'palette:blue']]))
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $blue);

        $colors = 'filters%5Bcolor%5D%5B%5D=palette%3Ablue&filters%5Bcolor%5D%5B%5D='.rawurlencode('قرمز');
        $this->getJson('/api/v1/products?locale=fa&'.$colors)
            ->assertOk()->assertJsonPath('total', 2)->assertJsonPath('data.0.id', $red)->assertJsonPath('data.1.id', $blue);
        $this->getJson('/api/v1/products?locale=fa&'.$colors.'&filters[size]=M')
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $red);
        $this->getJson('/api/v1/products?locale=fa&filters[color][invalid]=palette:blue')->assertUnprocessable();
        $this->getJson('/api/v1/products?locale=fa&filters[color][][]=palette:blue')->assertUnprocessable();

        $collection = CatalogTaxonomy::forType('collection')->newQuery()->create();
        $collection->translations()->create(['locale' => 'fa', 'name' => 'Colors', 'slug' => 'color-palette', 'status' => 'published']);
        TaxonomyMembership::sync($collection, [$red]);
        $this->getJson('/api/v1/collections/color-palette?locale=fa&'.$colors)
            ->assertOk()->assertJsonPath('products.total', 1)->assertJsonPath('products.data.0.id', $red);
    }

    #[DataProvider('storageModes')]
    public function test_admin_selects_basic_colors_with_an_empty_catalog(bool $relational): void
    {
        $this->useStorage($relational);
        $admin = $this->admin();
        $admin->givePermissionTo('catalog.filters.manage');
        $this->actingAs($admin, 'api');
        $settings = $this->getJson(self::ADMIN)->assertOk()
            ->assertJsonFragment(['key' => 'red', 'labels' => ['fa' => 'قرمز', 'en' => 'Red'], 'swatch' => '#dc2626'])
            ->json();
        $payload = [
            'version' => $settings['version'],
            'filters' => [[
                'key' => 'color', 'source' => 'color', 'labels' => ['fa' => 'رنگ', 'en' => 'Color'],
                'sections' => ['products'], 'options' => [], 'color_keys' => ['red', 'white'],
            ]],
        ];

        $this->putJson(self::ADMIN, $payload)->assertOk()->assertJsonPath('filters.0.color_keys', ['red', 'white']);
        $this->getJson(self::ADMIN)->assertOk()->assertJsonPath('filters.0.color_keys', ['red', 'white']);
        $this->getJson('/api/v1/catalog-filters?section=products&locale=en')->assertExactJson([[
            'key' => 'color', 'source' => 'color', 'label' => 'Color', 'control' => 'swatches',
            'options' => [
                ['value' => 'palette:red', 'label' => 'Red', 'swatch' => '#dc2626'],
                ['value' => 'palette:white', 'label' => 'White', 'swatch' => '#ffffff'],
            ],
        ]]);

        $payload['version']++;
        $payload['filters'][0]['color_keys'] = [];
        $this->putJson(self::ADMIN, $payload)->assertUnprocessable()->assertJsonValidationErrors('filters.0.color_keys');
        $payload['filters'][0]['color_keys'] = ['unlisted'];
        $this->putJson(self::ADMIN, $payload)->assertUnprocessable()->assertJsonValidationErrors('filters.0.color_keys.0');
    }

    public function test_filter_labels_follow_a_language_rename_and_protect_language_deletion(): void
    {
        $this->useStorage(true);
        $this->seed(RolesAndPermissionsSeeder::class);
        $admin = $this->admin();
        $admin->givePermissionTo(['catalog.filters.manage', 'catalog.languages.update', 'catalog.languages.delete']);
        $this->actingAs($admin, 'api');
        $settings = $this->getJson(self::ADMIN)->assertOk()->json();
        $material = [
            'key' => 'material', 'source' => 'custom', 'labels' => ['fa' => 'جنس', 'en' => 'Material'],
            'sections' => ['products'],
            'options' => [['key' => 'ceramic', 'labels' => ['en' => 'Ceramic'], 'product_ids' => []]],
        ];
        $version = $settings['version'];
        $this->putJson(self::ADMIN, ['version' => $version, 'filters' => [$material]])->assertOk();
        $this->putJson('/api/v1/admin/catalog/languages/en', [
            'code' => 'en-US', 'name' => 'English', 'direction' => 'ltr', 'is_active' => true, 'position' => 1,
        ])->assertOk();
        $this->getJson('/api/v1/catalog-filters?section=products&locale=en-US')->assertOk()
            ->assertJsonPath('0.label', 'Material')->assertJsonPath('0.options.0.label', 'Ceramic');
        $this->deleteJson('/api/v1/admin/catalog/languages/en-US')->assertConflict();
        $settings = $this->getJson(self::ADMIN)->assertOk()->assertJsonPath('version', $version + 2)->json();
        $this->putJson(self::ADMIN, ['version' => $settings['version'], 'filters' => $settings['filters']])->assertOk();
    }

    private function useStorage(bool $relational): void
    {
        if ($relational) {
            $this->assertSame('activated', (new CatalogFilterBackfill)->run(true, true)['status']);
        }
    }

    private function addColorVariant(int $category, int $product, array $variants): void
    {
        $model = DB::table('product_models')->insertGetId([
            'name' => "Model $product", 'slug' => "model-$product", 'category_id' => $category,
        ]);
        DB::table('products')->where('id', $product)->update(['product_model_id' => $model]);
        DB::table('content_translations')->insert([
            'entity_type' => 'product', 'product_id' => $product,
            'locale' => 'en', 'status' => 'published', 'name' => "Product $product", 'slug' => "product-$product",
        ]);
        foreach ($variants as $index => $fields) {
            $id = DB::table('catalog_variants')->insertGetId([
                'product_model_id' => $model, 'sku' => "color-$product-$index", 'price_toman' => 100,
                'stock' => $fields['stock'] ?? 1, 'is_active' => $fields['is_active'] ?? true,
                'selection_enabled' => $fields['selection_enabled'] ?? true,
            ]);
            foreach (['fa', 'en'] as $locale) {
                DB::table('content_translations')->insert([
                    'entity_type' => 'variant', 'variant_id' => $id,
                    'locale' => $locale, 'status' => 'published', 'color' => $fields[$locale], 'size' => $fields['size'] ?? null,
                ]);
            }
        }
    }

    private function admin(): User
    {
        return User::query()->create([
            'first_name' => 'Filter', 'last_name' => 'Admin', 'email' => 'filter-admin@example.test',
            'type' => User::TYPE_ADMIN, 'password' => 'unused', 'is_active' => true,
        ]);
    }

    private function product(string $slug, string $status = 'published'): int
    {
        $id = DB::table('products')->insertGetId([
            'name' => $slug, 'slug' => $slug, 'status' => $status, 'published_at' => now()->subDay(),
        ]);
        $this->publishProductFixture($id);

        return $id;
    }
}
