<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Modules\Catalog\Models\Category;
use Tests\TestCase;

class CatalogCategoryTest extends TestCase
{
    use RefreshDatabase;
    use \Tests\PublishesCatalogFixtures;

    public function test_admin_requires_permission_and_unique_slug(): void
    {
        $user = \Modules\Users\Models\User::create([
            'identifier' => 'catalog-admin', 'first_name' => 'Catalog', 'last_name' => 'Admin',
            'email' => 'catalog@example.test', 'password' => bcrypt('test-password'),
            'type' => 'admin', 'user_type' => 'Admin', 'is_active' => true,
        ]);
        $this->actingAs($user, 'api');
        $data = ['name' => 'ماگ', 'slug' => 'mugs'];
        $this->postJson('/api/v1/categories', $data)->assertForbidden();
        \Spatie\Permission\Models\Permission::firstOrCreate(['name' => 'catalog.categories.create', 'guard_name' => 'api'], [ 'display_name' => 'Create categories', 'group' => 'catalog', 'description' => 'Create catalog categories']);
        $user->givePermissionTo('catalog.categories.create');
        app(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();
        $user->unsetRelation('permissions');
        $this->actingAs($user->fresh(), 'api');
        $response = $this->postJson('/api/v1/categories', $data);
        $this->assertSame(201, $response->status(), $response->getContent());
        $this->postJson('/api/v1/categories', $data)->assertStatus(422);
        $this->assertDatabaseCount('catalog_categories', 1);
    }

    public function test_public_category_listing_and_validation(): void
    {
        $category = Category::create(['name' => 'ماگ', 'slug' => 'mugs']);
        $this->publishFixture('category', 'catalog_categories', $category->id, ['name', 'slug']);
        $this->getJson('/api/v1/categories')->assertOk()->assertJsonPath('data.0.slug', 'mugs');
        $this->getJson('/api/v1/categories?page=0')->assertStatus(422);
    }

    public function test_guest_cannot_create_categories(): void
    {
        $this->postJson('/api/v1/categories', ['name' => 'ماگ', 'slug' => 'mugs'])->assertUnauthorized();
        $this->assertDatabaseCount('catalog_categories', 0);
    }
}
