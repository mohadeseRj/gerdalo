<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Events\DesignerProductReviewChanged;
use Modules\Catalog\Models\Design;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\DesignFiles;
use Modules\Users\Models\User;
use Tests\Support\CreatesPanelAccounts;
use Tests\TestCase;

class DesignerProductWorkflowTest extends TestCase
{
    use CreatesPanelAccounts, RefreshDatabase;

    private const API = '/api/fa/v1/designer/products';
    private const ADMIN = '/api/v1/admin/designer-products';

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(DesignFiles::DISK);
    }

    private function person(string $type = 'designer', bool $accepted = true): User
    {
        return $this->panelAccount(['type' => $type], acceptedTerms: $accepted);
    }

    private function model(string $type): int
    {
        $slug = uniqid($type);
        $category = DB::table('catalog_categories')->insertGetId(['name' => 'Category', 'slug' => $slug]);
        $id = DB::table('product_models')->insertGetId(['name' => 'Raw '.$type, 'slug' => $slug, 'product_type' => $type, 'category_id' => $category]);
        DB::table('catalog_variants')->insert(['product_model_id' => $id, 'sku' => $slug, 'price_toman' => 50000, 'stock' => 7]);
        DB::table('designer_product_types')->insertOrIgnore([
            'product_type' => $type, 'min_width' => 80, 'min_height' => 80, 'max_pixels' => 50000, 'max_bytes' => 40000,
            'share_min_toman' => 2000, 'share_max_toman' => 10000,
        ]);

        return $id;
    }

    private function design(User $owner, string $type = 'mug'): int
    {
        $design = Design::create(['designer_id' => $owner->id, 'product_type' => $type]);
        $original = "original/validation-fixture-$design->id.png";
        $preview = "preview/validation-fixture-$design->id.webp";
        Storage::disk(DesignFiles::DISK)->put($original, 'already validated test image');
        Storage::disk(DesignFiles::DISK)->put($preview, 'validated preview fixture');

        return $design->versions()->create(['version' => 1, 'original_name' => 'Fixture.png', 'mime_type' => 'image/png',
            'width' => 100, 'height' => 100, 'size_bytes' => 100, 'sha256' => str_repeat('a', 64),
            'original_path' => $original, 'preview_path' => $preview])->id;
    }

    private function complete(User $owner): array
    {
        $id = $this->model('mug');

        return [
            'product_type' => 'mug', 'design_version_id' => $this->design($owner), 'share_toman' => 4000,
            'model_ids' => [$id], 'translations' => ['fa' => ['name' => 'ماگ آزمایشی', 'description' => '<p>توضیح <strong>طرح</strong></p>']],
        ];
    }

    public function test_owner_scoping_whitelist_and_eligibility(): void
    {
        $owner = $this->person();
        $other = $this->person();
        $payload = $this->complete($owner);
        $otherDesign = $this->design($other);
        $wrongModel = $this->model('shirt');
        $this->actingAs($owner, 'api');
        $this->postJson(self::API, ['share_toman' => 10001, 'model_ids' => [$wrongModel], 'design_version_id' => $otherDesign] + $payload)
            ->assertUnprocessable()->assertJsonValidationErrors(['share_toman', 'model_ids', 'design_version_id']);
        $created = $this->postJson(self::API, $payload + [
            'designer_id' => $other->id, 'review_status' => 'approved', 'status' => 'published',
            'main_image_url' => '/fake.webp', 'final_price' => 1,
        ])->assertCreated()->assertJsonPath('data.review_status', 'draft')->assertJsonPath('data.share_toman', 4000)
            ->assertJsonPath('data.translations.fa.status', 'draft');
        $productId = $created->json('data.id');
        $product = Product::findOrFail($productId);
        $this->assertSame($owner->id, $product->designer_id);
        $this->assertSame('draft', $product->status);
        $this->assertNull($product->main_image_url);
        $this->assertDatabaseHas('catalog_variants', ['product_model_id' => $product->product_model_id, 'stock' => 0, 'price_toman' => 50000]);
        $this->getJson('/api/fa/v1/designer/product-models?product_type=mug')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.variants.0.base_price_toman', 50000);
        $this->actingAs($other, 'api')->getJson(self::API.'/'.$productId)->assertNotFound();
        $this->postJson(self::API.'/'.$productId.'/submit', ['version' => 1])->assertNotFound();
        $this->deleteJson(self::API.'/'.$productId, ['version' => 1])->assertNotFound();
    }

    public function test_submission_reports_all_missing_fields_and_rechecks_terms_and_activity(): void
    {
        $this->model('mug');
        $owner = $this->person(accepted: false);
        $this->actingAs($owner, 'api');
        $id = $this->postJson(self::API, [
            'product_type' => 'mug', 'design_version_id' => null, 'share_toman' => null, 'model_ids' => [], 'translations' => [],
        ])->assertCreated()->json('data.id');
        $this->postJson(self::API.'/'.$id.'/submit', ['version' => 1])->assertUnprocessable()
            ->assertJsonValidationErrors(['design_version_id', 'share_toman', 'model_ids', 'translations.fa.name', 'translations.fa.description', 'terms']);
        $owner->forceFill(['is_active' => false])->save();
        $this->actingAs($owner, 'api')->postJson(self::API.'/'.$id.'/submit', ['version' => 1])->assertForbidden();
        $this->postJson(self::API)->assertForbidden();
    }

    public function test_transitions_permissions_audit_and_publication_are_independent(): void
    {
        Event::fake([DesignerProductReviewChanged::class]);
        $owner = $this->person();
        $owner->update(['type' => User::TYPE_CUSTOMER]);
        $payload = $this->complete($owner);
        $this->actingAs($owner, 'api');
        $created = $this->postJson(self::API, $payload)->assertCreated();
        $id = $created->json('data.id');
        $slug = $created->json('data.translations.fa.slug');
        unset($payload['product_type']);
        $this->postJson(self::API.'/'.$id.'/submit', ['version' => 1])->assertOk()->assertJsonPath('data.review_status', 'pending_review');
        $this->postJson(self::API.'/'.$id.'/submit', ['version' => 1])->assertConflict();
        $this->postJson(self::API.'/'.$id.'/submit', ['version' => 2])->assertConflict();
        $this->putJson(self::API.'/'.$id, ['version' => 2] + $payload)->assertConflict();
        $this->deleteJson(self::API.'/'.$id, ['version' => 2])->assertConflict();
        $this->postJson(self::ADMIN.'/'.$id.'/approve', ['version' => 2])->assertForbidden();
        $this->getJson('/api/fa/v1/designer/dashboard')->assertOk()->assertJsonPath('data.pending_review', 1);
        $admin = $this->person('admin');
        $this->actingAs($admin, 'api')->postJson(self::ADMIN.'/'.$id.'/approve', ['version' => 2])->assertForbidden();
        $admin->givePermissionTo(['designers.products.approve', 'designers.products.reject', 'designers.products.reopen']);
        $this->postJson(self::ADMIN.'/'.$id.'/reject', ['version' => 2])->assertUnprocessable();
        $this->postJson(self::ADMIN.'/'.$id.'/reject', ['version' => 2, 'reason' => 'Revise the art.'])->assertOk()
            ->assertJsonPath('data.review_reason', 'Revise the art.');
        $this->postJson(self::ADMIN.'/'.$id.'/approve', ['version' => 2])->assertConflict();
        $this->assertDatabaseHas('logs', ['actor_id' => $admin->id, 'action' => 'designer_product.reject', 'subject_id' => $id]);
        $this->actingAs($owner, 'api')->putJson(self::API.'/'.$id, ['version' => 3, 'share_toman' => 5000] + $payload)
            ->assertOk()->assertJsonPath('data.review_status', 'draft');
        $this->postJson(self::API.'/'.$id.'/submit', ['version' => 4])->assertOk();
        $this->actingAs($admin, 'api')->postJson(self::ADMIN.'/'.$id.'/approve', ['version' => 5])
            ->assertOk()->assertJsonPath('data.review_status', 'approved')->assertJsonPath('data.translations.fa.status', 'draft');
        $this->getJson('/api/v1/products/'.rawurlencode($slug))->assertNotFound();
        $product = Product::findOrFail($id);
        $product->update(['status' => 'published', 'published_at' => now()->subMinute()]);
        $product->translations()->update(['status' => 'published']);
        $this->getJson('/api/v1/products/'.rawurlencode($slug))->assertOk()
            ->assertJsonPath('original_price', 55000)->assertJsonMissingPath('variants.0.base_price_toman')
            ->assertJsonMissingPath('variants.0.designer_share_toman')->assertJsonMissingPath('designer_share_toman')->assertJsonPath('variants.0.stock', 0)
            ->assertJsonPath('is_purchasable', false);
        $this->actingAs($owner, 'api')->putJson(self::API.'/'.$id, ['version' => 6, 'share_toman' => 6000] + $payload)
            ->assertOk()->assertJsonPath('data.review_status', 'pending_review')->assertJsonPath('data.translations.fa.status', 'published');
        $this->getJson('/api/v1/products/'.rawurlencode($slug))->assertNotFound();
        $this->actingAs($admin, 'api')->postJson(self::ADMIN.'/'.$id.'/approve', ['version' => 7])->assertOk();
        $this->getJson('/api/v1/products/'.rawurlencode($slug))->assertOk()->assertJsonPath('original_price', 56000);
        $this->postJson(self::ADMIN.'/'.$id.'/reopen', ['version' => 8])->assertOk()->assertJsonPath('data.review_status', 'pending_review');
        $this->getJson('/api/v1/products/'.rawurlencode($slug))->assertNotFound();
        Event::assertDispatched(DesignerProductReviewChanged::class, fn ($event) => $event->after === 'approved' && $event->productId === $id);
    }

    public function test_pending_product_can_be_approved_and_published_with_one_versioned_request(): void
    {
        $this->seed(\Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder::class);
        $owner = $this->person();
        $payload = $this->complete($owner);
        $this->actingAs($owner, 'api');
        $creation = $this->postJson(self::API, $payload)->assertCreated();
        $id = $creation->json('data.id');
        $slug = $creation->json('data.translations.fa.slug');
        $this->postJson(self::API.'/'.$id.'/submit', ['version' => 1])->assertOk();
        $admin = $this->person('admin');
        $admin->givePermissionTo(['designers.products.approve', 'catalog.products.publish']);
        $route = self::ADMIN.'/'.$id.'/approve-and-publish';
        $this->actingAs($admin, 'api')->postJson($route, ['version' => 2])
            ->assertUnprocessable()->assertJsonValidationErrors('design_version_id');
        $this->assertDatabaseHas('products', ['id' => $id, 'status' => 'draft', 'review_status' => 'pending_review', 'version' => 2]);
        DB::table('design_versions')->where('id', $payload['design_version_id'])->update(['review_status' => 'approved']);
        $this->postJson($route, ['version' => 2])->assertOk()
            ->assertJsonPath('data.review_status', 'approved')->assertJsonPath('data.translations.fa.status', 'published');
        $this->getJson('/api/v1/products/'.rawurlencode($slug).'?locale=fa')->assertOk();
        $this->postJson($route, ['version' => 2])->assertConflict();
    }

    public function test_permanent_delete_checks_dependencies_and_list_query_count_is_constant(): void
    {
        $owner = $this->person();
        $payload = $this->complete($owner);
        $this->actingAs($owner, 'api');
        $id = $this->postJson(self::API, $payload)->assertCreated()->json('data.id');
        DB::enableQueryLog();
        DB::flushQueryLog();
        $this->getJson(self::API)->assertOk()->assertJsonPath('total', 1);
        $first = count(DB::getQueryLog());
        DB::disableQueryLog();
        for ($i = 0; $i < 4; $i++) {
            $this->postJson(self::API, $payload)->assertCreated();
        }
        DB::enableQueryLog();
        DB::flushQueryLog();
        $this->getJson(self::API)->assertOk()->assertJsonPath('total', 5);
        $this->assertSame($first, count(DB::getQueryLog()));
        DB::disableQueryLog();
        DB::table('product_images')->insert(['product_id' => $id, 'url' => '/dependent.webp']);
        $this->deleteJson(self::API.'/'.$id, ['version' => 1])->assertConflict();
        DB::table('product_images')->where('product_id', $id)->delete();
        DB::table('catalog_sales')->insert(['type' => 'ready', 'item_id' => $id, 'units' => 1]);
        $this->deleteJson(self::API.'/'.$id, ['version' => 1])->assertConflict();
        $this->assertDatabaseHas('catalog_sales', ['type' => 'ready', 'item_id' => $id, 'units' => 1]);
        DB::table('catalog_sales')->where('item_id', $id)->delete();
        $filter = DB::table('catalog_filters')->insertGetId(['scope' => 'product', 'key' => 'delete-check',
            'kind' => 'boolean', 'source' => 'manual', 'position' => 99]);
        DB::table('catalog_product_filter_values')->insert(['product_id' => $id, 'filter_id' => $filter, 'bool_value' => true]);
        $this->deleteJson(self::API.'/'.$id, ['version' => 1])->assertNoContent();
        $this->assertDatabaseMissing('products', ['id' => $id]);
        $this->assertDatabaseMissing('catalog_product_filter_values', ['product_id' => $id]);
        $this->getJson(self::API.'/'.$id)->assertNotFound();
    }

    public function test_review_queue_filters_and_design_decision_is_private_and_audited(): void
    {
        $owner = $this->person();
        $payload = $this->complete($owner);
        $this->actingAs($owner, 'api');
        $product = $this->postJson(self::API, $payload)->assertCreated()->json('data');
        $this->postJson(self::API.'/'.$product['id'].'/submit', ['version' => 1])->assertOk();
        $this->getJson(self::ADMIN)->assertForbidden();
        $staff = $this->person('admin');
        $this->actingAs($staff, 'api')->getJson(self::ADMIN)->assertForbidden();
        $staff->givePermissionTo(['designers.products.view', 'designers.designs.view', 'designers.products.approve']);
        $query = http_build_query(['product_type' => 'mug', 'designer_id' => $owner->id, 'q' => 'ماگ', 'to' => now()->toDateString()]);
        $this->getJson(self::ADMIN.'?'.$query)->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.designer.id', $owner->id);
        $this->getJson(self::ADMIN.'?product_type=poster')->assertOk()->assertJsonPath('total', 0);
        $this->getJson(self::ADMIN.'?designer=Fixture')->assertOk()->assertJsonPath('total', 1);
        $detail = $this->getJson(self::ADMIN.'/'.$product['id'])->assertOk()
            ->assertJsonPath('data.variants.0.original_price', 54000)
            ->assertJsonPath('data.design.id', $payload['design_version_id'])->assertJsonMissingPath('data.design.original_path')->json('data');
        $designUrl = '/api/v1/admin/designs/'.$detail['design']['design_id'].'/versions/'.$detail['design']['id'];
        $this->postJson($designUrl.'/reject', ['reason' => 'Artwork needs revision.'])->assertForbidden();
        $staff->givePermissionTo('designers.designs.reject');
        $this->postJson($designUrl.'/reject', ['reason' => 'Artwork needs revision.'])->assertOk()->assertJsonPath('data.review_status', 'rejected');
        $this->postJson($designUrl.'/reject')->assertConflict();
        $this->postJson(self::ADMIN.'/'.$product['id'].'/approve', ['version' => 2])->assertUnprocessable()
            ->assertJsonPath('errors.design_version_id.0', 'design.rejected');
        $audit = \Modules\Log\Models\LogEntry::where('action', 'design_version.rejected')->sole();
        $this->assertSame($staff->id, $audit->actor_id);
        $this->assertSame(['before' => null, 'after' => 'rejected', 'reason' => 'Artwork needs revision.'], $audit->meta);
    }

    public function test_catalog_publication_and_inventory_form_remain_the_only_publish_and_capacity_paths(): void
    {
        $this->seed(\Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder::class);
        Storage::fake('public');
        $owner = $this->person();
        $this->actingAs($owner, 'api');
        $response = $this->postJson(self::API, $this->complete($owner))->assertCreated();
        $id = $response->json('data.id');
        $slug = $response->json('data.translations.fa.slug');
        $this->postJson(self::API.'/'.$id.'/submit', ['version' => 1])->assertOk();
        $staff = $this->person('admin');
        $staff->givePermissionTo(['designers.products.approve', 'catalog.products.view', 'catalog.products.update',
            'catalog.products.publish', 'catalog.variants.manage', 'catalog.inventory.adjust', 'catalog.images.manage']);
        $this->actingAs($staff, 'api');
        $product = Product::with('productModel')->findOrFail($id);
        $productUrl = '/api/v1/admin/catalog/products/'.$id;
        $publish = [
            'category_id' => $product->productModel->category_id, 'base_price_toman' => 0, 'discount_percent' => 0,
            'status' => 'published', 'translations' => ['fa' => ['status' => 'published']],
        ];
        $this->putJson($productUrl, ['version' => 2] + $publish)->assertConflict();
        $this->patchJson($productUrl.'/translations/fa/publication', ['version' => 2, 'status' => 'published'])->assertConflict();
        $this->postJson(self::ADMIN.'/'.$id.'/approve', ['version' => 2])->assertOk();
        $this->getJson('/api/v1/products/'.rawurlencode($slug))->assertNotFound();
        $this->postJson($productUrl.'/images', ['image' => UploadedFile::fake()->image('catalog-image.png', 120, 120), 'is_primary' => true])->assertCreated();
        $this->putJson($productUrl, ['version' => 3] + $publish)->assertOk();
        $this->getJson('/api/v1/admin/catalog/products?product_id='.$id)->assertOk()->assertJsonPath('products.total', 1);
        $this->getJson('/api/v1/products/'.rawurlencode($slug))->assertOk()->assertJsonPath('is_purchasable', false)
            ->assertJsonPath('variants.0.stock', 0);
        $variant = DB::table('catalog_variants')->where('product_model_id', $product->product_model_id)->first();
        $this->postJson('/api/v1/admin/variants', [
            'product_model_id' => $product->product_model_id, 'stock' => 9, 'price_toman' => 5, 'sku' => 'UNSELECTED',
            'is_active' => true, 'reason' => 'Should use selected models.', 'translations' => ['fa' => ['model' => 'ماگ'], 'en' => ['model' => 'Mug']],
        ])->assertUnprocessable()->assertJsonValidationErrors('product_model_id');
        $this->postJson('/api/v1/admin/variants/'.$variant->id.'/inventory', ['stock' => 2, 'reason' => 'Counted in stock.', 'version' => $variant->version])->assertOk();
        $this->getJson('/api/v1/products/'.rawurlencode($slug))->assertOk()->assertJsonPath('is_purchasable', true)
            ->assertJsonPath('variants.0.stock', 2);
        $this->assertDatabaseHas('inventory_changes', ['variant_id' => $variant->id, 'actor_id' => $staff->id, 'before' => 0, 'after' => 2]);
    }
}
