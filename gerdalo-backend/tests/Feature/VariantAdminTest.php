<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\{Category, ProductModel};
use Modules\Users\Models\User;
use Tests\TestCase;

class VariantAdminTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        $this->seed(\Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder::class);
        $user = User::create(['email' => 'variant@example.test',
            'first_name' => 'Test', 'last_name' => 'Admin', 'password' => bcrypt('test'),
            'type' => 'admin', 'user_type' => 'Admin', 'is_active' => true]);
        $user->givePermissionTo(['catalog.variants.view', 'catalog.variants.manage', 'catalog.inventory.adjust']);
        $this->actingAs($user, 'api');
        return $user;
    }

    private function data(): array
    {
        $c = Category::create(['name' => 'Mugs', 'slug' => 'mugs']);
        $m = ProductModel::create(['category_id' => $c->id, 'name' => 'Mug', 'slug' => 'mug']);
        return ['product_model_id' => $m->id, 'sku' => 'MUG', 'price_toman' => 1000, 'stock' => 5,
            'is_active' => true, 'reason' => 'initial', 'translations' => [
                'fa' => ['color' => 'قرمز', 'size' => 'L', 'model' => 'کلاسیک'],
                'en' => ['color' => 'Red', 'size' => 'L', 'model' => 'Classic'],
            ]];
    }

    public function test_audited_updates_and_competing_edit_versions(): void
    {
        $user = $this->admin();
        $data = $this->data();
        $id = $this->postJson('/api/v1/admin/variants', $data)->assertCreated()->json('id');
        $url = '/api/v1/admin/variants/'.$id;
        $this->postJson($url.'/inventory', ['version' => 1, 'stock' => 3, 'reason' => 'correction'])->assertOk();
        // Two editors read version 1; only the first write may succeed.
        $this->postJson($url.'/inventory', ['version' => 1, 'stock' => 9, 'reason' => 'stale edit'])->assertStatus(409);
        $this->assertDatabaseHas('inventory_changes', ['actor_id' => $user->id, 'before' => 5, 'after' => 3, 'delta' => -2, 'reason' => 'correction']);
        $this->assertDatabaseCount('inventory_changes', 2);
        $edit=['version'=>2,'sku'=>'MUG','price_toman'=>1200,'is_active'=>false,'translations'=>$data['translations']];
        $this->putJson($url, $edit)->assertOk()->assertJsonPath('is_active', false)->assertJsonPath('translations.en.color','Red');
        $this->postJson($url.'/inventory', ['version' => 3, 'stock' => -1, 'reason' => 'bad'])->assertStatus(422);
        $this->postJson($url.'/inventory', ['version' => 3, 'stock' => 2])->assertStatus(422);
        $this->putJson($url, array_merge($edit,['version'=>3,'stock'=>2]))->assertStatus(422);
        $this->postJson('/api/v1/admin/variants', $data)->assertStatus(422);
        $this->postJson('/api/v1/admin/variants', array_replace($data, ['sku' => 'X', 'price_toman' => 1.5]))->assertStatus(422);
        $this->assertDatabaseHas('catalog_variants', ['id' => $id, 'stock' => 3]);
    }

    public function test_guest_and_admin_without_permission_are_denied(): void
    {
        $this->postJson('/api/v1/admin/variants', [])->assertUnauthorized();
        $user = $this->admin();
        $user->revokePermissionTo('catalog.variants.manage');
        $this->actingAs($user->fresh(), 'api');
        $this->postJson('/api/v1/admin/variants', [])->assertForbidden();
        $this->putJson('/api/v1/admin/variants/1', [])->assertForbidden();
        $user->revokePermissionTo('catalog.inventory.adjust');
        $this->actingAs($user->fresh(), 'api');
        $this->postJson('/api/v1/admin/variants/1/inventory', [])->assertForbidden();
    }

    public function test_standard_options_are_read_only_and_supply_variant_translations(): void
    {
        $this->admin();
        $data = $this->data();
        $product = DB::table('products')->insertGetId([
            'product_model_id' => $data['product_model_id'], 'name' => 'Mug', 'slug' => 'mug',
        ]);
        $this->getJson("/api/v1/admin/catalog/products/$product/variants")->assertOk()
            ->assertJsonCount(15, 'choices.color')
            ->assertJsonPath('choices.color.3', ['key' => 'red', 'labels' => ['fa' => 'قرمز', 'en' => 'Red'], 'swatch' => '#dc2626'])
            ->assertJsonPath('choices.size', fn (array $sizes) => array_column($sizes, 'key') === ['xs', 's', 'm', 'l', 'xl', '2xl', '3xl']);
        $this->postJson('/api/v1/admin/variants', array_replace_recursive($data, ['translations' => [
            'en' => ['color' => '#112233'],
        ]]))->assertUnprocessable()->assertJsonValidationErrors('color_key');
        $this->postJson('/api/v1/admin/variants', array_replace_recursive($data, ['translations' => [
            'en' => ['size' => '4XL'],
        ]]))->assertUnprocessable()->assertJsonValidationErrors('size_key');
        $this->postJson('/api/v1/admin/variants', $data + ['color_key' => 'new-color'])
            ->assertUnprocessable()->assertJsonValidationErrors('color_key');
        $this->assertDatabaseCount('catalog_variants', 0);

        $response = $this->postJson('/api/v1/admin/variants', $data + ['color_key' => 'navy', 'size_key' => '3xl'])
            ->assertCreated()->assertJsonPath('translations.fa.color', 'سرمه‌ای')
            ->assertJsonPath('translations.en.color', 'Navy')->assertJsonPath('translations.en.size', '3XL')
            ->assertJsonPath('translations.en.model', 'Classic');
        $this->assertDatabaseHas('catalog_variants', ['id' => $response->json('id'), 'color' => 'سرمه‌ای', 'size' => '3XL']);
    }

    public function test_edit_keeps_legacy_options_until_explicitly_replaced(): void
    {
        $this->admin();
        $data = $this->data();
        $id = DB::table('catalog_variants')->insertGetId([
            'product_model_id' => $data['product_model_id'], 'sku' => 'LEGACY', 'stock' => 5, 'price_toman' => 1000,
            'color' => '#112233', 'size' => 'بزرگ',
        ]);
        DB::table('content_translations')->insert([
            'entity_type' => 'variant', 'variant_id' => $id, 'locale' => 'en', 'status' => 'published',
            'color' => 'Custom blue', 'size' => 'Large',
        ]);
        $url = '/api/v1/admin/variants/'.$id;
        $edit = ['version' => 1, 'sku' => 'LEGACY', 'price_toman' => 1100, 'is_active' => true, 'translations' => [
            'fa' => ['model' => 'کلاسیک'], 'en' => ['model' => 'Classic'],
        ]];
        $this->putJson($url, $edit)->assertOk()->assertJsonPath('price_toman', 1100)
            ->assertJsonPath('color', '#112233')->assertJsonPath('size', 'بزرگ')
            ->assertJsonPath('translations.en.color', 'Custom blue')->assertJsonPath('translations.en.size', 'Large');
        $this->putJson($url, array_replace($edit, ['version' => 2, 'color_key' => null, 'size_key' => 'xs']))
            ->assertOk()->assertJsonPath('color', null)->assertJsonPath('size', 'XS')
            ->assertJsonPath('translations.en.color', null)->assertJsonPath('translations.en.size', 'XS');
        $this->assertDatabaseHas('catalog_variants', ['id' => $id, 'color' => null, 'size' => 'XS', 'stock' => 5]);
    }

    public function test_database_rejects_negative_stock_without_eloquent(): void
    {
        $this->admin();
        $data = $this->data();
        $id = $this->postJson('/api/v1/admin/variants', $data)->assertCreated()->json('id');
        $this->expectException(\Illuminate\Database\QueryException::class);
        DB::table('catalog_variants')->where('id', $id)->update(['stock' => -1]);
    }
}
