<?php

namespace Tests\Feature;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;
use Modules\Catalog\Services\TaxonomyMembership;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

final class PublicTaxonomyTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private function designer(string $slug): User
    {
        $designer = new User([
            'first_name' => 'Fixture', 'last_name' => $slug, 'email' => "$slug@example.test",
            'password' => 'unused', 'type' => User::TYPE_DESIGNER, 'is_active' => true,
        ]);
        $designer->forceFill(['designer_status' => 'approved'])->save();
        foreach (['fa', 'en'] as $code) {
            $designer->translations()->create([
                'entity_type' => 'designer', 'locale' => $code, 'status' => 'published',
                'name' => $slug, 'slug' => "$slug-$code",
            ]);
        }

        return $designer;
    }

    private function entry(string $type, ?User $owner, string $locale = 'fa', string $slug = 'shared'): CatalogTaxonomy
    {
        // A designer's collection is public once the team has approved it.
        $entry = CatalogTaxonomy::forType($type)->newQuery()->create(['designer_id' => $owner?->id]
            + ($type === 'collection' && $owner ? ['published_at' => now()] : []));
        $this->translate($entry, $locale, $slug);

        return $entry;
    }

    private function translate(CatalogTaxonomy $entry, string $locale, string $slug): void
    {
        $entry->translations()->create(['locale' => $locale, 'name' => "$slug-$locale", 'slug' => $slug, 'status' => 'published']);
    }

    private function makePurchasable(int $product): void
    {
        $category = Category::create(['name' => 'Base', 'slug' => "base-$product"]);
        $model = ProductModel::create(['name' => 'Base', 'slug' => "base-$product", 'category_id' => $category->id]);
        Variant::create(['product_model_id' => $model->id, 'sku' => "sku-$product", 'price_toman' => 1000, 'stock' => 3]);
        DB::table('products')->where('id', $product)->update(['product_model_id' => $model->id]);
    }

    private function product(?User $owner, int $number): int
    {
        $id = DB::table('products')->insertGetId([
            'designer_id' => $owner?->id, 'name' => "Product $number", 'slug' => "product-$number", 'published_at' => now()->subDay(),
        ]);
        $this->publishProductFixture($id);
        DB::table('content_translations')->insert([
            'entity_type' => 'product', 'product_id' => $id, 'locale' => 'en', 'name' => "English $number",
            'slug' => "product-en-$number", 'status' => 'published',
        ]);

        return $id;
    }

    public function test_visibility_matrix_of_entries_and_members_in_requested_language(): void
    {
        $designer = $this->designer('owner');
        $product = $this->product($designer, 1);
        foreach (['collection', 'tag'] as $type) {
            $entry = $this->entry($type, $designer, 'en');
            TaxonomyMembership::sync($entry, [$product]);
            $route = "/api/v1/designers/owner-en/{$type}s/shared?locale=en";
            foreach ([true, false] as $entryActive) {
                foreach (['published', 'draft'] as $translation) {
                    foreach ([true, false] as $languageActive) {
                        foreach ([[true, 'approved'], [false, 'approved'], [true, 'pending_review']] as [$ownerActive, $ownerStatus]) {
                            foreach (['published', 'draft'] as $productStatus) {
                                $entry->update(['is_active' => $entryActive]);
                                $entry->translations()->update(['status' => $translation]);
                                DB::table('languages')->where('code', 'en')->update(['is_active' => $languageActive]);
                                $designer->forceFill(['is_active' => $ownerActive, 'designer_status' => $ownerStatus])->save();
                                DB::table('products')->where('id', $product)->update(['status' => $productStatus]);
                                $response = $this->getJson($route);
                                if ($entryActive && $translation === 'published' && $languageActive && $ownerActive && $ownerStatus === 'approved') {
                                    $response->assertOk()->assertJsonPath('is_indexable', false)
                                        ->assertJsonPath('products.total', $productStatus === 'published' ? 1 : 0);
                                } else {
                                    $response->assertNotFound();
                                }
                            }
                        }
                    }
                }
            }
            DB::table('languages')->where('code', 'en')->update(['is_active' => true]);
            $designer->forceFill(['is_active' => true, 'designer_status' => 'approved'])->save();
            $entry->update(['is_active' => true, 'is_blocked' => true]);
            $entry->translations()->update(['status' => 'published']);
            $this->getJson($route)->assertNotFound();
            $entry->update(['is_blocked' => false]);
            $entry->translations()->update(['published_at' => now()->addDay()]);
            $this->getJson($route)->assertNotFound();
        }
    }

    public function test_index_sitemap_localizations_and_product_links_use_public_scope(): void
    {
        $owner = $this->designer('owner');
        $product = $this->product($owner, 1);
        $admin = $this->entry('collection', null, 'fa', 'admin');
        $this->translate($admin, 'en', 'english-admin');
        $collection = $this->entry('collection', $owner);
        $tag = $this->entry('tag', $owner);
        foreach ([$admin, $collection, $tag] as $entry) {
            TaxonomyMembership::sync($entry, [$product]);
        }
        $this->getJson('/api/v1/collections/admin')->assertOk()->assertJsonPath('is_indexable', true)
            ->assertJsonPath('available_locales', ['fa', 'en'])
            ->assertJsonPath('localized_paths.en', '/collections/english-admin');
        $this->getJson('/api/v1/collections/admin?locale=en')->assertNotFound();
        $this->getJson('/api/v1/catalog-sitemap/collections')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.path', '/collections/admin');
        $this->getJson('/api/v1/catalog-sitemap/collections?locale=en')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.path', '/collections/english-admin');
        $this->getJson('/api/v1/products/product-1')->assertOk()->assertJsonCount(2, 'collections')
            ->assertJsonPath('tags.0.path', '/designers/owner-fa/tags/shared');
        // A collection shows on the designer page only while something in it can be bought (F-438).
        $this->getJson('/api/v1/designers/owner-fa')->assertOk()->assertJsonCount(0, 'data.collections');
        $this->makePurchasable($product);
        $this->getJson('/api/v1/designers/owner-fa')->assertOk()->assertJsonCount(1, 'data.collections')
            ->assertJsonPath('data.collections.0.path', '/designers/owner-fa/collections/shared');
        $collection->update(['is_active' => false]);
        $tag->delete();
        $this->getJson('/api/v1/products/product-1')->assertOk()->assertJsonCount(1, 'collections')->assertJsonCount(0, 'tags');
        $this->getJson('/api/v1/designers/owner-fa')->assertOk()->assertJsonCount(0, 'data.collections');
        $admin->update(['is_active' => false]);
        $this->getJson('/api/v1/collections/admin')->assertNotFound();
        $this->getJson('/api/v1/catalog-sitemap/collections')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_pagination_order_and_query_count_after_membership_and_product_changes(): void
    {
        $entry = $this->entry('collection', null, 'fa', 'admin');
        $designer = $this->designer('owner');
        $tag = $this->entry('tag', $designer);
        $products = [];
        $counts = ['collection' => [], 'tag' => []];
        foreach (range(1, 26) as $number) {
            $products[] = $this->product($designer, $number);
            if (in_array($number, [1, 26], true)) {
                TaxonomyMembership::sync($entry, array_reverse($products));
                TaxonomyMembership::sync($tag, $products);
                $paths = ['collection' => '/api/v1/collections/admin', 'tag' => '/api/v1/designers/owner-fa/tags/shared'];
                foreach ($paths as $type => $path) {
                    DB::flushQueryLog();
                    DB::enableQueryLog();
                    $this->getJson($path)->assertOk()->assertJsonPath('products.total', $number)
                        ->assertJsonPath('products.data.0.id', $type === 'collection' ? end($products) : $products[0])
                        ->assertJsonCount(min($number, 24), 'products.data');
                    $counts[$type][] = count(DB::getQueryLog());
                    DB::disableQueryLog();
                }
            }
        }
        // Constant for any size; the collection page also reads its languages and the other collections.
        $this->assertSame(['collection' => [10, 10], 'tag' => [5, 5]], $counts);
        $this->getJson('/api/v1/collections/admin?page=2')->assertOk()->assertJsonCount(2, 'products.data')
            ->assertJsonPath('products.data.0.id', $products[1]);
        DB::table('products')->where('id', end($products))->update(['status' => 'draft']);
        $this->getJson('/api/v1/collections/admin')->assertOk()->assertJsonPath('products.total', 25)
            ->assertJsonPath('products.data.0.id', $products[24]);
        TaxonomyMembership::sync($entry, $products);
        $this->getJson('/api/v1/collections/admin')->assertOk()->assertJsonPath('products.data.0.id', $products[0]);
    }

    public function test_scoped_slugs_and_membership_are_enforced(): void
    {
        $owner = $this->designer('owner');
        $other = $this->designer('other');
        $foreign = $this->product($other, 2);
        foreach (['collection', 'tag'] as $type) {
            $entry = $this->entry($type, $owner);
            $this->entry($type, $other);
            $this->translate($entry, 'en', 'shared');
            try {
                TaxonomyMembership::sync($entry, [$foreign]);
                $this->fail('Cross-designer membership succeeded.');
            } catch (ValidationException $exception) {
                $this->assertArrayHasKey('product_ids', $exception->errors());
            }
            $duplicate = CatalogTaxonomy::forType($type)->newQuery()->create(['designer_id' => $owner->id]);
            try {
                $this->translate($duplicate, 'fa', 'shared');
                $this->fail('A duplicate slug was accepted within the same designer and language.');
            } catch (UniqueConstraintViolationException) {
                $this->assertCount(0, $duplicate->translations);
            }
        }
        $admin = $this->entry('collection', null);
        TaxonomyMembership::sync($admin, [$foreign]);
        $this->assertSame([$foreign], $admin->products()->pluck('products.id')->all());
        $this->expectException(UniqueConstraintViolationException::class);
        $this->entry('collection', null, 'en');
    }
}
