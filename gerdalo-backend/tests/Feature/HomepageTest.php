<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
use Modules\Media\Models\Media;
use Modules\Users\Models\User;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Models\BlogCategory;
use Tests\TestCase;

class HomepageTest extends TestCase
{
    use RefreshDatabase;

    public function test_home_uses_published_content_only_in_the_requested_language(): void
    {
        $category = $this->category('mugs', ['fa', 'en']);
        $this->category('only-fa', ['fa']);
        $inactive = $this->category('inactive', ['en']);
        DB::table('catalog_categories')->where('id', $inactive)->update(['is_active' => false]);
        $this->product($category, 'farsi', 'fa');
        $this->product($category, 'english', 'en');
        $this->product($category, 'english-draft', 'en', 'draft');
        $this->product($category, 'english-later', 'en', 'published', now()->addDay());
        $blogCategory = BlogCategory::create(['name' => 'Journal', 'slug' => 'journal']);
        foreach ([
            ['farsi-post', 'fa', now()->subDay()],
            ['english-post', 'en', now()->subDay()],
            ['draft-post', 'en', null],
            ['scheduled-post', 'en', now()->addDay()],
        ] as [$slug, $locale, $publishedAt]) {
            Blog::create(['title' => $slug, 'slug' => $slug, 'locale' => $locale, 'published_at' => $publishedAt,
                'blog_category_id' => $blogCategory->id]);
        }

        $this->getJson('/api/v1/home?locale=en')->assertOk()
            ->assertJsonCount(1, 'categories')->assertJsonPath('categories.0.slug', 'mugs-en')
            ->assertJsonCount(1, 'products')->assertJsonPath('products.0.slug', 'english')
            ->assertJsonPath('products.0.main_image_url', '/storage/english.webp')
            ->assertJsonPath('products.0.original_price', 100)
            ->assertJsonPath('products.0.final_price', 75)
            ->assertJsonPath('products.0.has_discount', true)
            ->assertJsonCount(1, 'posts')->assertJsonPath('posts.0.slug', 'english-post');
        $this->getJson('/api/v1/home?locale=fa')->assertOk()
            ->assertJsonCount(2, 'categories')
            ->assertJsonCount(1, 'products')->assertJsonPath('products.0.slug', 'farsi')
            ->assertJsonCount(1, 'posts')->assertJsonPath('posts.0.slug', 'farsi-post');
        $this->getJson('/api/en/v1/blog')->assertOk()->assertJsonPath('data.total', 1);
        $this->getJson('/api/en/v1/blog/english-post')->assertOk()->assertJsonPath('data.locale', 'en');
        $this->getJson('/api/en/v1/blog/farsi-post')->assertNotFound();
        $this->getJson('/api/v1/home?locale=fr')->assertNotFound();
    }

    public function test_admin_settings_are_gone_and_the_public_home_keeps_its_saved_count_and_cache(): void
    {
        $this->freezeTime();
        $url = '/api/fa/v1/website/pages/homepage-settings';
        $this->seed(RolesAndPermissionsSeeder::class);
        $admin = User::create([
            'identifier' => 'HOMEADMIN', 'first_name' => 'Home', 'last_name' => 'Admin',
            'email' => 'home-admin@example.test', 'password' => bcrypt('test-password'),
            'type' => User::TYPE_ADMIN, 'user_type' => User::USER_TYPE_ADMIN, 'is_active' => true,
        ]);
        $admin->givePermissionTo('pages.update');
        $this->actingAs($admin->fresh(), 'api');
        $this->getJson($url)->assertNotFound();
        $this->putJson($url, ['latest_product_count' => 3])->assertNotFound();

        $category = $this->category('test-category', ['en']);
        foreach (range(1, 10) as $index) {
            $this->product($category, "product-$index", 'en');
        }
        $home = '/api/v1/home?locale=en';
        $this->getJson($home)->assertJsonCount(8, 'products')->assertJsonPath('products.0.slug', 'product-10');
        DB::table('homepage_settings')->insert(['id' => 1, 'latest_product_count' => 3]);
        $this->product($category, 'newest', 'en');
        $this->getJson($home)->assertJsonCount(8, 'products')->assertJsonPath('products.0.slug', 'product-10');
        $this->travel(61)->seconds();
        $this->getJson($home)->assertJsonCount(3, 'products')
            ->assertJsonPath('products.0.slug', 'newest')->assertJsonPath('products.2.slug', 'product-9');
    }

    public function test_integer_discount_matches_sql_at_half_toman_and_maximum_price(): void
    {
        $this->product($this->category('mugs', ['en']), 'mug', 'en');
        $variant = \Modules\Catalog\Models\Variant::where('sku', 'mug')->firstOrFail();
        $product = \Modules\Catalog\Models\Product::where('slug', 'mug')->firstOrFail();
        foreach ([[101, 50, 50], [9007199254740991, 99, 90071992547410], [101, 100, 0]] as [$base, $percent, $expected]) {
            $variant->update(['price_toman' => $base]);
            $product->update(['discount_percent' => $percent]);
            $this->assertSame($expected, \Modules\Catalog\Services\ListingPrice::finalToman($base, 0, $percent));
            $this->getJson('/api/v1/home?locale=en')->assertJsonPath('products.0.final_price', $expected);
        }
    }

    public function test_publication_discount_and_designer_status_invalidate_homepage(): void
    {
        $this->product($this->category('mugs', ['en']), 'mug', 'en');
        $product = \Modules\Catalog\Models\Product::where('slug', 'mug')->firstOrFail();
        $home = '/api/v1/home?locale=en';
        $this->getJson($home)->assertJsonPath('products.0.final_price', 75);
        $product->update(['discount_percent' => 10]);
        $this->getJson($home)->assertJsonPath('products.0.final_price', 90);
        $product->update(['status' => 'draft']);
        $this->getJson($home)->assertJsonCount(0, 'products');
        $designer = User::create(['email' => 'home-designer@example.test', 'first_name' => 'Test', 'last_name' => 'Designer',
            'type' => 'customer', 'user_type' => User::USER_TYPE_BASIC, 'password' => bcrypt('test'), 'is_active' => true]);
        $designer->forceFill(['designer_status' => 'approved'])->save();
        $product->update(['status' => 'published', 'designer_id' => $designer->id]);
        $this->getJson($home)->assertJsonPath('products.0.is_purchasable', true);
        $designer->forceFill(['designer_status' => 'disabled'])->save();
        $this->getJson($home)->assertJsonPath('products.0.is_purchasable', false);
    }

    public function test_price_changes_invalidate_homepage_immediately(): void
    {
        $this->product($this->category('mugs', ['en']), 'mug', 'en');
        $home = '/api/v1/home?locale=en';
        $this->getJson($home)->assertJsonPath('products.0.final_price', 75);
        \Modules\Catalog\Models\Variant::where('sku', 'mug')->firstOrFail()->update(['price_toman' => 200]);
        $this->getJson($home)->assertJsonPath('products.0.final_price', 150);
    }

    public function test_empty_payload_and_bounded_query_count_with_media(): void
    {
        $this->getJson('/api/v1/home?locale=en')->assertOk()
            ->assertExactJson(['categories' => [], 'products' => [], 'posts' => []]);
        $journal = BlogCategory::create(['name' => 'Journal', 'slug' => 'journal']);
        foreach (range(1, 30) as $index) {
            $category = $this->category("category-$index", ['en']);
            $this->product($category, "product-$index", 'en');
            $photo = Media::create(['filename' => "post-$index.webp", 'original_filename' => 'original.webp',
                'mime_type' => 'image/webp', 'size' => 1024, 'disk' => 'public',
                'path' => "post-$index.webp", 'type' => Media::TYPE_IMAGE, 'width' => 640, 'height' => 480]);
            Blog::create(['title' => "Post $index", 'slug' => "post-$index", 'locale' => 'en',
                'published_at' => now()->subDay(), 'blog_category_id' => $journal->id, 'photo_id' => $photo->id]);

            if (in_array($index, [1, 30], true)) {
                Cache::flush();
                $this->assertSame(7, $this->homeQueries(min($index, 3)));
                $this->assertSame(1, $this->homeQueries(min($index, 3)));
            }
        }
    }

    private function homeQueries(int $postCount): int
    {
        DB::enableQueryLog();
        DB::flushQueryLog();
        try {
            $this->getJson('/api/v1/home?locale=en')->assertOk()->assertJsonCount($postCount, 'posts')
                ->assertJsonPath('posts.0.photo.width', 640);

            return count(DB::getQueryLog());
        } finally {
            DB::disableQueryLog();
        }
    }

    private function category(string $slug, array $locales): int
    {
        $id = DB::table('catalog_categories')->insertGetId(['name' => $slug, 'slug' => $slug]);
        foreach ($locales as $locale) {
            DB::table('content_translations')->insert([
                'entity_type' => 'category', 'category_id' => $id, 'name' => $slug,
                'slug' => "$slug-$locale", 'locale' => $locale, 'status' => 'published',
            ]);
        }

        return $id;
    }

    private function product(int $category, string $slug, string $locale, string $status = 'published', $date = null): void
    {
        $model = DB::table('product_models')->insertGetId(['category_id' => $category, 'name' => $slug, 'slug' => $slug]);
        DB::table('catalog_variants')->insert(['product_model_id' => $model, 'sku' => $slug, 'price_toman' => 100, 'stock' => 1]);
        $product = DB::table('products')->insertGetId([
            'product_model_id' => $model, 'name' => $slug, 'slug' => $slug, 'published_at' => now()->subDay(),
            'discount_percent' => 25, 'main_image_url' => "/storage/$slug.webp",
        ]);
        DB::table('content_translations')->insert([
            'entity_type' => 'product', 'product_id' => $product, 'name' => $slug, 'slug' => $slug,
            'locale' => $locale, 'status' => $status, 'published_at' => $date,
        ]);
    }
}
