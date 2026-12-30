<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Http\Controllers\ManageTaxonomyController;
use Modules\Catalog\Models\CatalogCollection;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

/** Publishing rules of Gerdalo and designer collections (F-346, F-444 to F-456). */
final class CollectionTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const STUDIO = '/api/fa/v1/designer/collections';
    private const ADMIN = '/api/v1/admin/catalog/collections';
    private const QUEUE = '/api/v1/admin/reviews/collection';

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    private function user(string $name, string $type = 'designer'): User
    {
        $user = new User(['first_name' => $name, 'last_name' => 'Fixture', 'email' => "$name@example.test",
            'password' => 'unused', 'type' => $type, 'is_active' => true]);
        $user->forceFill(['designer_status' => $type === 'designer' ? 'approved' : null, 'email_verified_at' => now()])->save();
        if ($type === 'designer') {
            $user->assignRole('designer');
            $user->translations()->create(['entity_type' => 'designer', 'locale' => 'fa', 'name' => $name, 'slug' => $name, 'status' => 'published']);
        }

        return $user;
    }

    private function admin(): User
    {
        $admin = $this->user('operator', 'admin');
        $admin->givePermissionTo([...array_keys(ManageTaxonomyController::PERMISSIONS), 'panel.reviews.view', 'panel.reviews.approve']);

        return $admin;
    }

    /** A published ready product; `stock` null leaves it without any variant to buy. */
    private function product(?User $owner, string $slug, ?int $stock = 3, int $price = 1000, ?Category $category = null): int
    {
        $category ??= $this->category('mugs');
        $model = ProductModel::create(['name' => $slug, 'slug' => "model-$slug", 'category_id' => $category->id]);
        if ($stock !== null) Variant::create(['product_model_id' => $model->id, 'sku' => "sku-$slug", 'price_toman' => $price, 'stock' => $stock]);
        $id = DB::table('products')->insertGetId(['designer_id' => $owner?->id, 'slug' => $slug, 'name' => $slug,
            'status' => 'published', 'review_status' => 'approved', 'published_at' => now()->subDay(), 'product_model_id' => $model->id]);
        $this->publishProductFixture($id);

        return $id;
    }

    private function category(string $slug): Category
    {
        $category = Category::firstOrCreate(['slug' => $slug], ['name' => ucfirst($slug)]);
        $category->translations()->firstOrCreate(['locale' => 'fa'],
            ['entity_type' => 'category', 'name' => ucfirst($slug), 'slug' => $slug, 'status' => 'published']);

        return $category;
    }

    private function cover(): UploadedFile
    {
        return UploadedFile::fake()->image('cover.png', 40, 30);
    }

    private function write(string $path, array $payload, ?UploadedFile $image = null)
    {
        $data = ['payload' => json_encode($payload)] + ($image ? ['image' => $image] : [])
            + (isset($payload['version']) ? ['_method' => 'PUT'] : []);

        return $this->post($path, $data, ['Accept' => 'application/json']);
    }

    private function named(string $name): array
    {
        return ['translations' => ['fa' => ['name' => $name]]];
    }

    private function row(int $id): CatalogCollection
    {
        return CatalogCollection::findOrFail($id);
    }

    public function test_initial_publication_needs_three_published_products_a_cover_and_the_team(): void
    {
        $owner = $this->user('sara');
        $admin = $this->admin();
        $products = [$this->product($owner, 'a'), $this->product($owner, 'b'), $this->product($owner, 'c')];
        $this->actingAs($owner, 'api');
        $id = $this->write(self::STUDIO, $this->named('هدیهٔ یلدا') + ['product_ids' => array_slice($products, 0, 2)], $this->cover())
            ->assertCreated()->assertJsonPath('data.translations.fa.slug', 'هدیه-یلدا')->json('data.id');
        $public = '/api/v1/designers/sara/collections/'.rawurlencode($this->row($id)->translations()->value('slug'));
        $this->getJson($public)->assertNotFound();
        $this->postJson(self::STUDIO."/$id/submit", ['version' => 1])->assertUnprocessable()->assertJsonValidationErrors('product_ids');
        // Publication is never the designer's own switch.
        $this->write(self::STUDIO."/$id", ['version' => 1, 'product_ids' => $products,
            'translations' => ['fa' => ['status' => 'published']]])->assertOk();
        $this->getJson($public)->assertNotFound();
        $this->postJson(self::STUDIO."/$id/submit", ['version' => 2])->assertNoContent();

        $this->actingAs($admin, 'api');
        $this->getJson(self::QUEUE)->assertOk()->assertJsonPath('data.0.id', $id)->assertJsonPath('counts.collection', 1);
        $this->getJson(self::QUEUE."/$id")->assertOk()->assertJsonPath('proposed.names.fa', 'هدیهٔ یلدا')->assertJsonPath('published', null);
        $this->postJson(self::QUEUE."/$id", ['version' => 3, 'action' => 'changes'])->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->postJson(self::QUEUE."/$id", ['version' => 2, 'action' => 'approve'])->assertConflict();
        $this->postJson(self::QUEUE."/$id", ['version' => 3, 'action' => 'approve'])->assertOk()->assertJsonPath('next', null);
        $this->getJson($public)->assertOk()->assertJsonPath('is_indexable', false)->assertJsonPath('products.total', 3)
            ->assertJsonPath('designer.path', '/designers/sara');
        $this->assertDatabaseHas('notifications', ['notifiable_id' => $owner->id]);
    }

    public function test_a_new_name_and_cover_wait_while_the_approved_ones_stay_public(): void
    {
        $owner = $this->user('sara');
        $admin = $this->admin();
        $products = [$this->product($owner, 'a'), $this->product($owner, 'b'), $this->product($owner, 'c')];
        $this->actingAs($owner, 'api');
        $id = $this->write(self::STUDIO, $this->named('first') + ['product_ids' => $products], $this->cover())->assertCreated()->json('data.id');
        $this->postJson(self::STUDIO."/$id/submit", ['version' => 1])->assertNoContent();
        $this->actingAs($admin, 'api');
        $this->postJson(self::QUEUE."/$id", ['version' => 2, 'action' => 'approve'])->assertOk();
        $live = $this->row($id)->image_path;

        $this->actingAs($owner, 'api');
        $this->write(self::STUDIO."/$id", ['version' => 3, 'translations' => ['fa' => ['name' => 'second', 'description' => 'now']]], $this->cover())
            ->assertOk()->assertJsonPath('data.review_status', 'pending')->assertJsonPath('data.proposal.names.fa', 'second');
        // The description is not reviewed; the name and cover are.
        $this->getJson('/api/v1/designers/sara/collections/first')->assertOk()->assertJsonPath('name', 'first')
            ->assertJsonPath('description', 'now')->assertJsonPath('image_url', Storage::disk('public')->url($live));
        $this->actingAs($admin, 'api');
        $this->postJson(self::QUEUE."/$id", ['version' => 4, 'action' => 'changes', 'reason' => 'clearer name'])->assertOk();
        $this->getJson('/api/v1/designers/sara/collections/first')->assertJsonPath('name', 'first');
        $this->actingAs($owner, 'api');
        $this->getJson(self::STUDIO."/$id")->assertJsonPath('data.review_status', 'changes')->assertJsonPath('data.review_note', 'clearer name');
        $this->postJson(self::STUDIO."/$id/submit", ['version' => 5])->assertNoContent();
        $this->actingAs($admin, 'api');
        $this->postJson(self::QUEUE."/$id", ['version' => 6, 'action' => 'approve'])->assertOk();
        // The address does not move with the name.
        $this->getJson('/api/v1/designers/sara/collections/first')->assertOk()->assertJsonPath('name', 'second');
        Storage::disk('public')->assertMissing($live);
    }

    public function test_the_active_limit_of_a_designer(): void
    {
        $owner = $this->user('sara');
        $admin = $this->admin();
        $products = [$this->product($owner, 'a'), $this->product($owner, 'b'), $this->product($owner, 'c')];
        $this->actingAs($admin, 'api');
        $this->getJson('/api/v1/admin/catalog/collection-settings')->assertOk()->assertJsonPath('data.limit', 20);
        $this->putJson('/api/v1/admin/catalog/collection-settings', ['limit' => 1])->assertOk()->assertJsonPath('data.limit', 1);
        $this->actingAs($owner, 'api');
        $make = fn (string $name) => $this->write(self::STUDIO, $this->named($name) + ['product_ids' => $products], $this->cover())
            ->assertCreated()->json('data.id');
        [$first, $second] = [$make('one'), $make('two')];
        $this->postJson(self::STUDIO."/$first/submit", ['version' => 1])->assertNoContent();
        $this->postJson(self::STUDIO."/$second/submit", ['version' => 1])->assertUnprocessable()->assertJsonValidationErrors('limit');
        $this->getJson('/api/fa/v1/designer/collection-limit')->assertJsonPath('data.active', 1)->assertJsonPath('data.limit', 1);
        // Switching one off frees its place; switching it on again needs a free one.
        $this->write(self::STUDIO."/$first", ['version' => 2, 'is_active' => false])->assertOk();
        $this->postJson(self::STUDIO."/$second/submit", ['version' => 1])->assertNoContent();
        $this->write(self::STUDIO."/$first", ['version' => 3, 'is_active' => true])->assertUnprocessable()->assertJsonValidationErrors('limit');
    }

    public function test_a_scheduled_gerdalo_collection_opens_and_closes_on_time_and_needs_english_for_english(): void
    {
        $this->actingAs($this->admin(), 'api');
        $products = [$this->product(null, 'a'), $this->product(null, 'b'), $this->product(null, 'c')];
        $body = fn (array $ids) => ['translations' => ['fa' => ['name' => 'yalda', 'slug' => 'yalda', 'status' => 'published']], 'product_ids' => $ids];
        $this->write(self::ADMIN, $body(array_slice($products, 0, 2)), $this->cover())->assertUnprocessable()->assertJsonValidationErrors('product_ids');
        $this->write(self::ADMIN, $body($products))->assertUnprocessable()->assertJsonValidationErrors('image');
        $this->write(self::ADMIN, $body($products) + ['starts_at' => now()->addDay()->toIso8601String(),
            'ends_at' => now()->toIso8601String()], $this->cover())->assertUnprocessable()->assertJsonValidationErrors('ends_at');
        $this->write(self::ADMIN, $body($products) + ['starts_at' => now()->addDay()->toIso8601String(),
            'ends_at' => now()->addDays(3)->toIso8601String(), 'seo' => ['fa' => ['title' => 'عنوان گوگل']]], $this->cover())->assertCreated();

        $this->getJson('/api/v1/collections/yalda')->assertNotFound();
        $this->getJson('/api/v1/collections')->assertOk()->assertJsonPath('total', 0);
        $this->travel(25)->hours();
        $this->getJson('/api/v1/collections/yalda')->assertOk()->assertJsonPath('is_indexable', true)->assertJsonPath('seo.title', 'عنوان گوگل')->assertJsonPath('seo.description', 'yalda');
        $this->getJson('/api/v1/collections')->assertJsonPath('data.0.path', '/collections/yalda')->assertJsonPath('data.0.products_count', 3);
        $this->getJson('/api/v1/collections/yalda?locale=en')->assertNotFound();
        $this->getJson('/api/v1/collections?locale=en')->assertJsonPath('total', 0);
        $this->travel(3)->days();
        $this->getJson('/api/v1/collections/yalda')->assertNotFound();
        $this->getJson('/api/v1/catalog-sitemap/collections')->assertJsonCount(0, 'data');
    }

    private function gerdalo(string $slug, array $products, int $position = 0): CatalogCollection
    {
        $entry = CatalogCollection::create(['designer_id' => null, 'position' => $position, 'published_at' => now()]);
        $entry->translations()->create(['locale' => 'fa', 'name' => $slug, 'slug' => $slug, 'status' => 'published']);
        $entry->products()->sync(array_combine($products, array_map(fn ($at) => ['position' => $at], array_keys($products))));

        return $entry;
    }

    public function test_order_sorts_category_filter_out_of_range_page_and_other_collections(): void
    {
        $shirts = $this->category('shirts');
        $mug = $this->product(null, 'mug', 3, 3000);
        $gone = $this->product(null, 'gone', 0, 500);
        $shirt = $this->product(null, 'shirt', 3, 1000, $shirts);
        $this->gerdalo('main', [$mug, $gone, $shirt], 1);
        $this->gerdalo('shirts-too', [$shirt]);
        $this->gerdalo('mugs-only', [$mug]);
        $empty = $this->gerdalo('empty', [$gone]);

        $ids = fn (string $query) => array_column($this->getJson("/api/v1/collections/main$query")->assertOk()->json('products.data'), 'id');
        // The builder's order, with what cannot be bought at the end (F-448).
        $this->assertSame([$mug, $shirt, $gone], $ids(''));
        $this->assertSame([$shirt, $mug, $gone], $ids('?sort=price_asc'));
        $this->assertSame([$mug, $shirt, $gone], $ids('?sort=price_desc'));
        $this->assertSame([$shirt], $ids("?category=$shirts->id"));
        $this->getJson('/api/v1/collections/main?page=9')->assertOk()->assertJsonPath('products.current_page', 1)
            ->assertJsonCount(2, 'categories')->assertJsonCount(2, 'others');
        $this->getJson('/api/v1/collections/shirts-too')->assertJsonCount(0, 'categories')
            // The one sharing a category comes first.
            ->assertJsonPath('others.0.path', '/collections/main');
        $this->getJson('/api/v1/collections/main?intro=1')->assertOk()->assertJsonPath('products_count', 3)->assertJsonMissingPath('products');
        // Nothing to buy: off the list, still reached by its address (F-453).
        $this->assertNotContains('/collections/empty', array_column($this->getJson('/api/v1/collections')->json('data'), 'path'));
        $this->getJson('/api/v1/collections/empty')->assertOk()->assertJsonPath('unavailable', true)->assertJsonCount(3, 'others');

        $this->actingAs($this->admin(), 'api');
        $order = CatalogCollection::orderBy('id')->pluck('id')->reverse()->values()->all();
        $this->putJson('/api/v1/admin/catalog/collection-order', ['ids' => $order])->assertNoContent();
        $this->assertSame(1, $empty->refresh()->position);
        $this->assertSame(['mugs-only', 'shirts-too', 'main'], array_column($this->getJson('/api/v1/collections')->json('data'), 'name'));
    }

    public function test_designer_collection_in_english_a_suspended_designer_and_private_view_counts(): void
    {
        $owner = $this->user('sara');
        $own = [$this->product($owner, 'a'), $this->product($owner, 'b')];
        $entry = CatalogCollection::create(['designer_id' => $owner->id, 'published_at' => now()]);
        $entry->translations()->create(['locale' => 'fa', 'name' => 'نام فارسی', 'slug' => 'mine', 'status' => 'published']);
        $entry->products()->sync(array_fill_keys($own, ['position' => 0]));
        $this->gerdalo('shared', [...$own, $this->product(null, 'house')]);

        // No English name: the Persian one is shown (F-454).
        $this->getJson('/api/v1/designers/sara/collections/mine?locale=en')->assertOk()
            ->assertJsonPath('name', 'نام فارسی')->assertJsonPath('is_indexable', false);
        $this->getJson('/api/v1/catalog-sitemap/collections')->assertJsonCount(1, 'data');

        $this->postJson('/api/v1/collection-views', ['id' => $entry->id])->assertNoContent();
        $this->postJson('/api/v1/collection-views', ['id' => $entry->id])->assertNoContent();
        $this->assertStringNotContainsString('views', $this->getJson('/api/v1/designers/sara/collections/mine')->getContent());
        $this->actingAs($owner, 'api');
        $this->getJson(self::STUDIO."/$entry->id")->assertJsonPath('data.views', 2);
        auth('api')->forgetUser();

        $owner->forceFill(['designer_status' => 'suspended'])->save();
        $this->getJson('/api/v1/designers/sara/collections/mine')->assertNotFound();
        $this->getJson('/api/v1/collections/shared')->assertOk()->assertJsonPath('products.total', 1)->assertJsonPath('products_count', 1);
        $this->postJson('/api/v1/collection-views', ['id' => $entry->id])->assertNoContent();
        $this->assertSame(2, (int) DB::table('catalog_collection_views')->sum('views'));
    }

    public function test_header_distributes_results_and_rechecks_publication_and_stock(): void
    {
        $artist = $this->user('spring');
        $item = $this->product($artist, 'spring-bag');
        $this->product($artist, 'spring-shirt');
        $this->gerdalo('spring-set', [$item]);
        $this->gerdalo('spring-empty', [$this->product(null, 'other', 0)]);
        $category = \Modules\Website\Blog\Models\BlogCategory::create(['name' => 'Journal', 'slug' => 'journal']);
        foreach (['spring-news' => now(), 'spring' => now(), 'spring-draft' => null, 'spring-later' => now()->addDay()] as $slug => $date) {
            \Modules\Website\Blog\Models\Blog::create(['title' => $slug, 'slug' => $slug, 'published_at' => $date,
                'blog_category_id' => $category->id]);
        }
        $url = '/api/v1/search-suggestions?q=spring';
        $data = $this->getJson($url)->assertOk()->assertJsonCount(5, 'data')->json('data');
        $this->assertSame(['product', 'designer', 'collection', 'article', 'product'], array_column($data, 'type'));
        $this->assertSame('/designers/spring', $data[1]['href']);
        $this->assertSame('/collections/spring-set', $data[2]['href']);
        $this->assertSame('/blog/spring', $data[3]['href']);
        $this->assertSame(['type', 'title', 'href', 'image', 'locale'], array_keys($data[0]));
        $this->getJson('/api/v1/catalog-listing?q=spring-set')->assertJsonPath('total', 1);
        DB::table('catalog_variants')->update(['stock' => 0]);
        $this->getJson($url)->assertJsonMissing(['type' => 'collection']);
        $this->getJson('/api/v1/catalog-listing?q=spring-set')->assertJsonPath('total', 0);
        DB::table('products')->update(['is_visible' => false]);
        $this->getJson($url)->assertJsonCount(3, 'data')->assertJsonMissing(['type' => 'product']);
        $artist->update(['is_active' => false]);
        $this->getJson($url)->assertJsonCount(2, 'data')->assertJsonMissing(['type' => 'designer']);
    }

    public function test_header_limits_rapid_requests(): void
    {
        $url = '/api/v1/search-suggestions?q=ab';
        for ($i = 0; $i < 60; $i++) {
            $this->getJson($url)->assertOk();
        }
        $this->getJson($url)->assertStatus(429);
    }

    public function test_search_uses_public_fields_and_literal_normalized_text(): void
    {
        $artist = $this->user('artist');
        $item = $this->product($artist, 'blue');
        $this->product(null, 'bag');
        DB::table('content_translations')->where('product_id', $item)->update(['name' => '<b>کیف ۱۲</b>']);
        foreach (['كيف ١2', 'کیف ۱۲', 'کیف‌۱۲', 'کیف۱۲', '<b>'] as $term) {
            $query = '?q='.urlencode($term);
            $this->getJson('/api/v1/search-suggestions'.$query)->assertOk()
                ->assertJsonPath('data.0.title', '<b>کیف ۱۲</b>')->assertJsonPath('data.0.href', '/products/blue');
            $this->getJson('/api/v1/catalog-listing'.$query)->assertJsonPath('total', 1);
        }
        $this->getJson('/api/v1/search-suggestions?q=كيف&locale=en')->assertJsonPath('data.0.locale', 'fa');
        $this->getJson('/api/v1/catalog-listing?q=artist')->assertJsonPath('total', 1);
        $this->getJson('/api/v1/catalog-listing?q=mugs')->assertJsonPath('total', 2);
        $this->getJson('/api/v1/search-suggestions?q=%25_')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/search-suggestions?q=a')->assertStatus(422);
        $this->getJson('/api/v1/search-suggestions?q='.str_repeat('a', 101))->assertStatus(422);
    }
}
