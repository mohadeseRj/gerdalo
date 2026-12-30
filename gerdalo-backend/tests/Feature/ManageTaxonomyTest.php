<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Http\Controllers\ManageTaxonomyController;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

final class ManageTaxonomyTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const STUDIO = '/api/fa/v1/designer/';
    private const ADMIN = '/api/v1/admin/catalog/';

    private function actor(string $name, string $type = 'designer', string $status = 'approved'): User
    {
        $user = new User(['first_name' => $name, 'last_name' => 'Fixture', 'email' => "$name@example.test",
            'password' => 'unused', 'type' => $type, 'is_active' => true]);
        $user->forceFill(['designer_status' => $type === 'designer' ? $status : null, 'email_verified_at' => now()])->save();
        if ($type === 'designer') {
            $user->assignRole('designer');
            $user->translations()->create(['entity_type' => 'designer', 'locale' => 'fa', 'name' => $name, 'slug' => $name, 'status' => 'published']);
        }

        return $user;
    }

    private function product(User $designer, string $slug, string $status = 'published'): int
    {
        $id = DB::table('products')->insertGetId(['designer_id' => $designer->id, 'slug' => $slug, 'name' => $slug,
            'status' => $status, 'review_status' => 'approved', 'published_at' => now()->subDay()]);
        $this->publishProductFixture($id);

        return $id;
    }

    private function payload(string $slug): array
    {
        return ['translations' => ['fa' => ['name' => $slug, 'slug' => $slug, 'status' => 'published']]];
    }

    /** Stands for the review that publishes a designer collection. */
    private function approve(int $collection): void
    {
        DB::table('catalog_collections')->where('id', $collection)->update(['published_at' => now()]);
        DB::table('content_translations')->where('collection_id', $collection)->update(['status' => 'published']);
    }

    public function test_designer_idor_owner_search_product_membership_and_atomic_reorder(): void
    {
        $first = $this->actor('first');
        $second = $this->actor('second');
        $one = $this->product($first, 'own-published');
        $two = $this->product($first, 'own-draft', 'draft');
        $foreign = $this->product($second, 'foreign');
        $this->actingAs($first, 'api');
        foreach (['collections', 'tags'] as $type) {
            $path = self::STUDIO.$type;
            $data = $this->payload('shared');
            $this->postJson($path, $data + ['product_ids' => ['not-a-list' => $one]])->assertUnprocessable()->assertJsonValidationErrors('product_ids');
            $this->postJson($path, $data + ['designer_id' => $second->id])->assertUnprocessable();
            $this->postJson($path, $data + ['product_ids' => [$foreign]])->assertUnprocessable()->assertJsonValidationErrors('product_ids');
            // Only published products join a collection; one unpublished later stays a member (F-448, F-453).
            if ($type === 'collections') {
                $this->postJson($path, $data + ['product_ids' => [$one, $two]])->assertUnprocessable()->assertJsonValidationErrors('product_ids');
                DB::table('products')->where('id', $two)->update(['status' => 'published']);
                $member = $this->postJson($path, $this->payload('holder') + ['product_ids' => [$one, $two]])->assertCreated()->json('data.id');
                $this->deleteJson("$path/$member", ['version' => 1])->assertNoContent();
                $this->assertDatabaseMissing('catalog_collections', ['id' => $member]);
                $this->assertDatabaseMissing('content_translations', ['collection_id' => $member]);
            }
            $id = $this->postJson($path, $data + ['product_ids' => [$one, $two]])->assertCreated()->json('data.id');
            DB::table('products')->where('id', $two)->update(['status' => 'draft']);
            $this->getJson("$path/$id")->assertJsonPath('data.products_count', 2)->assertJsonPath('data.public_count', 1)->json('data.id');
            $this->getJson("$path/products?q=foreign&designer_id=$second->id")->assertOk()->assertJsonPath('total', 0);
            $this->getJson("$path/products?q=own-draft")->assertOk()->assertJsonPath('total', $type === 'tags' ? 1 : 0);
            $this->actingAs($second, 'api');
            $this->getJson("$path?designer_id=$first->id")->assertOk()->assertJsonCount(0, 'data');
            $this->getJson("$path/$id")->assertNotFound();
            $this->putJson("$path/$id", ['version' => 1, 'product_ids' => [$foreign]])->assertNotFound();
            $this->deleteJson("$path/$id", ['version' => 1])->assertNotFound();
            $this->actingAs($first, 'api');
            $this->putJson("$path/$id", ['version' => 1, 'product_ids' => [$two, $one]])->assertOk()->assertJsonPath('data.version', 2);
            $this->putJson("$path/$id", ['version' => 1, 'product_ids' => [$one]])->assertConflict();
            if ($type === 'collections') {
                $this->getJson("$path/$id")->assertJsonPath('data.products.0.id', $two);
            }
            $this->deleteJson("$path/$id", ['version' => 2])->assertNoContent();
            $this->getJson("/api/v1/designers/first/$type/shared")->assertNotFound();
            $this->assertDatabaseHas('products', ['id' => $one, 'review_status' => 'approved', 'deleted_at' => null]);
        }
    }

    public function test_limits_image_publication_and_moderation_have_separate_permissions_and_audit(): void
    {
        Storage::fake('public');
        config(['catalog.taxonomies.designer_collections' => 1, 'catalog.taxonomies.collection_products' => 1]);
        $owner = $this->actor('owner');
        $other = $this->actor('other');
        $one = $this->product($owner, 'first');
        $two = $this->product($other, 'second');
        $admin = $this->actor('operator', 'admin');
        $path = self::STUDIO.'collections';
        $this->actingAs($owner, 'api');
        $this->postJson($path, $this->payload('one') + ['product_ids' => [$one, $two]])->assertUnprocessable();
        $id = $this->postJson($path, $this->payload('one') + ['product_ids' => [$one]])->assertCreated()->json('data.id');
        $this->postJson($path, $this->payload('two'))->assertUnprocessable()->assertJsonValidationErrors('translations');
        $this->post("$path/$id", ['_method' => 'PUT', 'version' => 1,
            'image' => UploadedFile::fake()->createWithContent('invalid.png', '<svg></svg>')], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('image');
        $this->post("$path/$id", ['_method' => 'PUT', 'payload' => json_encode(['version' => 1, 'product_ids' => []]),
            'image' => UploadedFile::fake()->image('cover.png', 32, 24)], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('data.version', 2)->assertJsonPath('data.products_count', 0);
        $this->assertCount(1, Storage::disk('public')->allFiles('catalog/collections'));

        $this->actingAs($admin, 'api');
        $path = self::ADMIN.'collections';
        $this->getJson($path)->assertForbidden();
        $admin->givePermissionTo(['catalog.taxonomies.view', 'catalog.taxonomies.update', 'catalog.taxonomies.create']);
        $this->getJson("$path?designer_id=$owner->id&q=one")->assertOk()->assertJsonPath('data.0.id', $id);
        $this->putJson("$path/$id", ['version' => 2, 'is_blocked' => true, 'stop_reason' => 'name'])->assertForbidden();
        // A designer's collection keeps its own content; the team only stops it (F-455).
        $this->putJson("$path/$id", ['version' => 2, 'product_ids' => [$one]])->assertUnprocessable()->assertJsonValidationErrors('product_ids');
        $this->putJson("$path/$id", ['version' => 2, 'translations' => ['fa' => ['status' => 'draft']]])
            ->assertUnprocessable()->assertJsonValidationErrors('translations');
        $this->deleteJson("$path/$id", ['version' => 2])->assertForbidden();
        $this->postJson($path, $this->payload('admin'))->assertForbidden();
        $admin->givePermissionTo(array_keys(ManageTaxonomyController::PERMISSIONS));
        $draft = ['translations' => ['fa' => ['name' => 'admin', 'slug' => 'admin', 'status' => 'draft']]];
        $this->postJson($path, $draft + ['designer_id' => $owner->id])->assertUnprocessable()->assertJsonValidationErrors('designer_id');
        $this->postJson($path, $draft + ['product_ids' => [$two]])->assertCreated();
        $this->putJson("$path/$id", ['version' => 2, 'is_active' => false])->assertUnprocessable();
        $this->putJson("$path/$id", ['version' => 2, 'is_blocked' => true])->assertUnprocessable()->assertJsonValidationErrors('stop_reason');
        $this->approve($id);
        $this->getJson('/api/v1/designers/owner/collections/one')->assertOk();
        $this->putJson("$path/$id", ['version' => 2, 'is_blocked' => true, 'stop_reason' => 'name'])->assertOk()
            ->assertJsonPath('data.is_blocked', true)->assertJsonPath('data.stop_reason', 'name');
        $this->getJson('/api/v1/designers/owner/collections/one')->assertNotFound();
        $audit = \Modules\Log\Models\LogEntry::query()->where('action', 'taxonomy.update')->where('actor_id', $admin->id)->firstOrFail();
        $this->assertSame(false, $audit->meta['before']['is_blocked']);
        $this->assertSame(true, $audit->meta['after']['is_blocked']);
        $this->actingAs($owner, 'api');
        $this->putJson(self::STUDIO."collections/$id", ['version' => 3, 'is_blocked' => false])->assertUnprocessable();
        $this->putJson(self::STUDIO."collections/$id", ['version' => 3, 'is_active' => true])->assertOk();
        $this->getJson('/api/v1/designers/owner/collections/one')->assertNotFound();
        $owner->forceFill(['is_active' => false])->save();
        $this->postJson(self::STUDIO.'tags', $this->payload('forbidden'))->assertForbidden();
    }

    public function test_product_taxonomy_changes_preserve_approved_and_reject_foreign_selection(): void
    {
        $owner = $this->actor('owner');
        $other = $this->actor('other');
        $own = $this->product($owner, 'product');
        $foreign = $this->product($other, 'foreign');
        $this->actingAs($other, 'api');
        $tag = $this->postJson(self::STUDIO.'tags', $this->payload('foreign'))->assertCreated()->json('data.id');
        $this->actingAs($owner, 'api');
        $collection = $this->postJson(self::STUDIO.'collections', $this->payload('mine'))->assertCreated()->json('data.id');
        $this->putJson(self::STUDIO."products/$foreign/taxonomies", ['version' => 1, 'collection_ids' => [$collection]])->assertNotFound();
        $path = self::STUDIO."products/$own/taxonomies";
        $this->putJson($path, ['version' => 1, 'tag_ids' => [$tag]])->assertUnprocessable()->assertJsonValidationErrors('tag_ids');
        $this->putJson($path, ['version' => 1, 'collection_ids' => [$collection]])->assertOk()
            ->assertJsonPath('data.collection_ids', [$collection])->assertJsonPath('data.review_status', 'approved');
        $this->approve($collection);
        $this->getJson('/api/v1/designers/owner/collections/mine')->assertOk()->assertJsonPath('products.total', 1);
        $this->putJson($path, ['version' => 2, 'collection_ids' => []])->assertOk()->assertJsonPath('data.review_status', 'approved');
        $this->getJson('/api/v1/designers/owner/collections/mine')->assertOk()->assertJsonPath('products.total', 0);
    }
}
