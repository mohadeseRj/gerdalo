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
        $user = User::create(['identifier' => 'variant-admin', 'email' => 'variant@example.test',
            'first_name' => 'Test', 'last_name' => 'Admin', 'password' => bcrypt('test'),
            'type' => 'admin', 'user_type' => 'Admin', 'is_active' => true]);
        $user->givePermissionTo('catalog.variants.manage');
        $this->actingAs($user, 'api');
        return $user;
    }

    private function data(): array
    {
        $c = Category::create(['name' => 'Mugs', 'slug' => 'mugs']);
        $m = ProductModel::create(['category_id' => $c->id, 'name' => 'Mug', 'slug' => 'mug']);
        return ['product_model_id' => $m->id, 'sku' => 'MUG', 'price_toman' => 1000, 'stock' => 5, 'reason' => 'initial'];
    }

    public function test_audited_updates_and_competing_edit_versions(): void
    {
        $user = $this->admin();
        $data = $this->data();
        $id = $this->postJson('/api/v1/admin/variants', $data)->assertCreated()->json('id');
        $url = '/api/v1/admin/variants/'.$id;
        $this->patchJson($url, ['version' => 1, 'stock' => 3, 'reason' => 'correction'])->assertOk();
        // Two editors read version 1; only the first write may succeed.
        $this->patchJson($url, ['version' => 1, 'stock' => 9, 'reason' => 'stale edit'])->assertStatus(409);
        $this->assertDatabaseHas('inventory_changes', ['actor_id' => $user->id, 'before' => 5, 'after' => 3, 'delta' => -2, 'reason' => 'correction']);
        $this->assertDatabaseCount('inventory_changes', 2);
        $this->patchJson($url, ['version' => 2, 'is_active' => false])->assertOk()->assertJsonPath('is_active', false);
        $this->patchJson($url, ['version' => 3, 'is_active' => true])->assertOk()->assertJsonPath('is_active', true);
        $this->patchJson($url, ['version' => 4, 'stock' => -1, 'reason' => 'bad'])->assertStatus(422);
        $this->patchJson($url, ['version' => 4, 'stock' => 2])->assertStatus(422);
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
        $this->patchJson('/api/v1/admin/variants/1', [])->assertForbidden();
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
