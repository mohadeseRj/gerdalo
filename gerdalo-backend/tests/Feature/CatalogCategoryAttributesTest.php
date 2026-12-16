<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
use Modules\Catalog\Services\CatalogFilterBackfill;
use Modules\Users\Models\User;
use Tests\Support\CreatesPanelAccounts;
use Tests\TestCase;

final class CatalogCategoryAttributesTest extends TestCase
{
    use CreatesPanelAccounts, RefreshDatabase;

    private const ADMIN = '/api/v1/admin/catalog';

    private const STUDIO = '/api/fa/v1/designer';

    public function test_admin_builds_reusable_category_filters_and_stores_only_applicable_attributes(): void
    {
        $this->activate();
        $this->admin();
        $mugs = $this->category('mugs');
        $shirts = $this->category('shirts');
        $initial = $this->getJson(self::ADMIN."/categories/$mugs/filters")->assertOk()
            ->assertJsonCount(2, 'filter_ids')->json();
        $color = $initial['filter_ids'][0];
        $size = $initial['filter_ids'][1];
        $this->putJson(self::ADMIN."/categories/$mugs", [
            'version' => 1, 'translations' => [], 'filter_entries' => [
                ['id' => $size], ['definition' => $this->definition('multi_select', 'جنس', 'Material', [
                    ['labels' => ['fa' => 'سرامیک', 'en' => 'Ceramic']],
                    ['labels' => ['fa' => 'استیل', 'en' => 'Steel']],
                ])], ['definition' => $this->definition('numeric_range', 'ظرفیت', 'Capacity')],
                ['definition' => $this->definition('boolean', 'قابل شست‌وشو', 'Washable')], ['id' => $color],
            ],
        ])->assertOk()->assertJsonPath('version', 2);
        $fields = $this->getJson(self::ADMIN."/categories/$mugs/attribute-fields")->assertOk()->assertJsonCount(3, 'fields')->json('fields');
        [$material, $capacity, $washable] = array_column($fields, 'id');
        $this->assertSame(['fa' => 'جنس', 'en' => 'Material'], array_reverse($fields[0]['labels'], true));
        $ceramic = $fields[0]['options'][0]['id'];
        $this->assertSame([$size, $material, $capacity, $washable, $color],
            $this->getJson(self::ADMIN."/categories/$mugs/filters")->assertOk()->json('filter_ids'));

        $library = $this->getJson(self::ADMIN.'/filter-library')->assertOk()->json();
        $this->putJson(self::ADMIN."/filter-library/$material", ['version' => $library['version'], 'definition' => $this->definition(
            'multi_select', 'جنس بدنه', 'Body material', array_reverse($fields[0]['options']),
        )])->assertOk();
        $this->getJson(self::ADMIN."/categories/$mugs/attribute-fields")->assertOk()
            ->assertJsonPath('fields.0.options.1.id', $ceramic);
        $this->putJson(self::ADMIN."/categories/$shirts", [
            'version' => 1, 'translations' => [], 'filter_entries' => [['id' => $washable]],
        ])->assertOk();
        $this->getJson(self::ADMIN."/categories/$shirts/attribute-fields")->assertExactJson(['fields' => [$fields[2]]]);

        $payload = [
            'category_id' => $mugs, 'translations' => ['en' => ['name' => 'Mug']], 'status' => 'draft',
            'base_price_toman' => 0, 'discount_percent' => 0,
            'attributes' => [
                ['filter_id' => $material, 'value' => [$ceramic]],
                ['filter_id' => $capacity, 'value' => '۲٥۰٫٥٠'],
                ['filter_id' => $washable, 'value' => false],
            ],
        ];
        $created = $this->postJson(self::ADMIN.'/products', $payload)->assertCreated()->json();
        $id = $created['id'];
        $values = array_column($created['attributes'], 'value', 'filter_id');
        $this->assertSame([$ceramic], $values[$material]);
        $this->assertSame('250.5', $values[$capacity]);
        $this->assertFalse($values[$washable]);
        $this->getJson(self::ADMIN."/products/$id")->assertOk()->assertJsonCount(3, 'product.attributes');
        $payload['version'] = 1;
        $payload['category_id'] = $shirts;
        $this->putJson(self::ADMIN."/products/$id", $payload)->assertUnprocessable()
            ->assertJsonValidationErrors('attributes.0.filter_id');
        $payload['category_id'] = $mugs;
        $payload['attributes'] = [['filter_id' => $color, 'value' => []]];
        $this->putJson(self::ADMIN."/products/$id", $payload)->assertUnprocessable()
            ->assertJsonValidationErrors('attributes.0.filter_id');
        $payload['category_id'] = $shirts;
        unset($payload['attributes']);
        $this->putJson(self::ADMIN."/products/$id", $payload)->assertOk()->assertJsonCount(1, 'attributes')
            ->assertJsonPath('attributes.0.value', false);
        $this->assertDatabaseHas('catalog_product_filter_options', ['product_id' => $id, 'option_id' => $ceramic]);

        $this->admin(['catalog.categories.update']);
        $this->putJson(self::ADMIN."/categories/$shirts", [
            'version' => 2, 'translations' => [], 'filter_entries' => [['definition' => $this->definition('boolean', 'نمونه', 'Sample')]],
        ])->assertForbidden();
    }

    public function test_designer_fields_follow_draft_models_and_existing_product_category(): void
    {
        $this->activate();
        $this->admin();
        $mugs = $this->category('mugs');
        $shirts = $this->category('shirts');
        $first = $this->model($mugs, 'raw-mug');
        $second = $this->model($shirts, 'raw-shirt');
        foreach ([$mugs => 'Mug feature', $shirts => 'Shirt feature'] as $category => $name) {
            $this->putJson(self::ADMIN."/categories/$category", [
                'version' => 1, 'translations' => [], 'filter_entries' => [['definition' => $this->definition('boolean', 'ویژگی', $name)]],
            ])->assertOk();
        }

        $owner = $this->panelAccount();
        $other = $this->panelAccount();
        $this->actingAs($owner, 'api');
        $base = self::STUDIO.'/product-attributes?product_type=printable';
        $default = $this->getJson($base)->assertOk()->assertJsonPath('data.category_id', $mugs)
            ->assertJsonPath('data.fields.0.labels.en', 'Mug feature')->json('data.fields.0.id');
        $selected = $this->getJson($base."&model_ids[]=$second")->assertOk()->assertJsonPath('data.category_id', $shirts)
            ->assertJsonPath('data.fields.0.labels.en', 'Shirt feature')->json('data.fields.0.id');
        $this->getJson($base."&model_ids[]=$second&model_ids[]=$first")->assertOk()->assertJsonPath('data.category_id', $mugs);
        $draft = [
            'product_type' => 'printable', 'design_version_id' => null, 'share_toman' => null,
            'model_ids' => [$second], 'translations' => [],
            'attributes' => [['filter_id' => $selected, 'value' => true]],
        ];
        $product = $this->postJson(self::STUDIO.'/products', $draft)->assertCreated()->assertJsonPath('data.category_id', $shirts)
            ->assertJsonPath('data.attributes.0.value', true)->json('data.id');
        $this->getJson(self::STUDIO."/product-attributes?product_id=$product")->assertOk()
            ->assertJsonPath('data.fields.0.id', $selected);
        unset($draft['product_type']);
        $draft['version'] = 1;
        $draft['model_ids'] = [$first];
        $draft['attributes'] = [['filter_id' => $default, 'value' => true]];
        $this->putJson(self::STUDIO."/products/$product", $draft)->assertUnprocessable()
            ->assertJsonValidationErrors('attributes.0.filter_id');
        $draft['attributes'] = [['filter_id' => $selected, 'value' => false]];
        $this->putJson(self::STUDIO."/products/$product", $draft)->assertOk()->assertJsonPath('data.category_id', $shirts)
            ->assertJsonPath('data.attributes.0.value', false);
        $this->actingAs($other, 'api')->getJson(self::STUDIO."/product-attributes?product_id=$product")->assertNotFound();
    }

    private function activate(): void
    {
        $this->seed(RolesAndPermissionsSeeder::class);
        $this->assertSame('activated', (new CatalogFilterBackfill)->run(true, true)['status']);
    }

    private function admin(array $permissions = ['catalog.categories.create', 'catalog.categories.update', 'catalog.products.create',
        'catalog.products.update', 'catalog.products.view', 'catalog.filters.manage']): void
    {
        $admin = $this->panelAccount(['type' => User::TYPE_ADMIN], status: null);
        $admin->givePermissionTo($permissions);
        $this->actingAs($admin, 'api');
    }

    private function category(string $name): int
    {
        return $this->postJson(self::ADMIN.'/categories', [
            'position' => 0, 'is_active' => true, 'translations' => ['en' => ['name' => $name]],
        ])->assertCreated()->json('id');
    }

    private function definition(string $kind, string $fa, string $en, array $options = []): array
    {
        return ['kind' => $kind, 'labels' => ['fa' => $fa, 'en' => $en], 'options' => $options];
    }

    private function model(int $category, string $slug): int
    {
        $model = DB::table('product_models')->insertGetId([
            'category_id' => $category, 'name' => $slug, 'slug' => $slug, 'product_type' => 'printable',
        ]);
        DB::table('catalog_variants')->insert(['product_model_id' => $model, 'sku' => $slug, 'price_toman' => 50000, 'stock' => 7]);
        DB::table('designer_product_types')->insertOrIgnore([
            'product_type' => 'printable', 'min_width' => 80, 'min_height' => 80, 'max_pixels' => 50000,
            'max_bytes' => 40000, 'share_min_toman' => 2000, 'share_max_toman' => 10000,
        ]);

        return $model;
    }
}
