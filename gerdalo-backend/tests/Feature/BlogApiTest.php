<?php

namespace Tests\Feature;

/**
 * Blog API feature tests. Require pdo_sqlite (phpunit uses in-memory SQLite by default).
 * Run: php artisan test tests/Feature/BlogApiTest.php
 */
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Modules\Users\Models\User;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Models\BlogCategory;
use Modules\Website\Blog\Models\BlogTag;
use Modules\Website\Blog\Models\Faq;
use Modules\Website\SEO\Models\SeoOverride;
use Tymon\JWTAuth\Facades\JWTAuth;
use Tests\TestCase;

class BlogApiTest extends TestCase
{
    use RefreshDatabase;

    protected User $websiteEditor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(\Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder::class);
        $this->websiteEditor = User::create([
            'identifier' => 'WE0001',
            'first_name' => 'Web',
            'last_name' => 'Editor',
            'email' => 'website-editor@test.com',
            'phone' => '09120000001',
            'password' => Hash::make('password'),
            'type' => User::TYPE_ADMIN,
            'user_type' => User::USER_TYPE_ADMIN,
            'user_level_id' => null,
            'is_active' => true,
            'role_ids' => [],
            'email_verified_at' => now(),
        ]);
        $this->websiteEditor->assignRole('content-editor');
        $this->websiteEditor->givePermissionTo('blog.categories.delete');
    }

    protected function authHeader(): array
    {
        $token = JWTAuth::fromUser($this->websiteEditor);
        DB::table('panel_sessions')->updateOrInsert(['token_hash' => hash('sha256', $token)], [
            'user_id' => $this->websiteEditor->id, 'started_at' => now(), 'last_activity_at' => now(),
        ]);

        return ['Authorization' => 'Bearer ' . $token];
    }

    protected function url(string $path): string
    {
        return '/api/en/v1/website/blog' . $path;
    }

    public function test_public_blog_respects_language_publication_indexing_and_related_selection(): void
    {
        $category = BlogCategory::create(['name' => 'Journal', 'slug' => 'journal']);
        $post = fn ($slug, $locale, $published) => Blog::create([
            'title' => $slug, 'slug' => $slug, 'locale' => $locale, 'published_at' => $published,
            'blog_category_id' => $category->id,
        ]);
        $article = $post('current', 'en', now()->subDay());
        $older = $post('older', 'en', now()->subDays(3));
        $recent = $post('recent', 'en', now()->subDays(2));
        $draft = $post('draft', 'en', null);
        $other = $post('other-language', 'fa', now()->subDay());
        $deleted = $post('deleted', 'en', now()->subDay());
        $deleted->delete();
        SeoOverride::create(['entity_type' => 'blog_post', 'entity_id' => $recent->id, 'seo_title' => 'Recent', 'is_indexable' => false]);
        Faq::create(['type' => 'blog', 'entity_id' => $article->id, 'title' => 'Question', 'body' => 'Answer', 'sort_order' => 1]);
        Faq::create(['type' => 'blog', 'entity_id' => $article->id, 'title' => 'Hidden', 'is_active' => false]);

        $this->getJson('/api/en/v1/blog?indexable=1')->assertOk()->assertJsonPath('data.total', 2);
        $this->getJson('/api/en/v1/blog/current')->assertOk()
            ->assertJsonPath('data.related_blogs.0.id', $recent->id)->assertJsonCount(2, 'data.related_blogs')
            ->assertJsonPath('data.faqs.0.title', 'Question')->assertJsonCount(1, 'data.faqs');
        $article->relatedBlogs()->sync([$older->id, $other->id, $draft->id]);
        $this->getJson('/api/en/v1/blog/current')->assertOk()
            ->assertJsonCount(1, 'data.related_blogs')->assertJsonPath('data.related_blogs.0.id', $older->id);
        $this->getJson("/api/fa/v1/blog/{$article->id}/faqs")->assertNotFound();
        $this->getJson("/api/en/v1/blog/{$draft->id}/faqs")->assertNotFound();
        $this->getJson('/api/en/v1/blog/deleted')->assertNotFound();
        DB::table('languages')->where('code', 'en')->update(['is_active' => false]);
        $this->getJson('/api/en/v1/blog')->assertOk()->assertJsonPath('data.total', 0);
        $this->getJson('/api/en/v1/blog/current')->assertNotFound();
    }

    public function test_blog_html_is_clean_on_write_and_on_public_read_with_stable_anchors(): void
    {
        $category = BlogCategory::create(['name' => 'Journal', 'slug' => 'journal']);
        $content = '<h2>Topic</h2><h4>Topic</h4><h3></h3><script>hidden</script>'
            .'<iframe src="/unknown"></iframe><p onclick="example">Reading</p>'
            .'<a href="https://example.test" target="_blank">Link</a><img src="/media/example.png" alt="&lt;Example&gt;">';
        $create = $this->postJson($this->url('/'), [
            'title' => 'Safe post', 'blog_category_id' => $category->id,
            'published_at' => now()->subDay()->toDateTimeString(), 'body' => $content,
        ], $this->authHeader())->assertCreated();
        $blog = Blog::findOrFail($create->json('data.id'));
        $this->assertStringNotContainsString('onclick', $blog->body);
        $this->assertStringNotContainsString('hidden', $blog->body);
        $this->assertStringNotContainsString('<iframe', $blog->body);
        $this->assertStringContainsString('rel="noopener noreferrer" target="_blank"', $blog->body);
        $this->assertStringContainsString('alt="&lt;Example&gt;" loading="lazy"', $blog->body);
        $read = $this->getJson('/api/fa/v1/blog/safe-post')->assertOk()
            ->assertJsonCount(2, 'data.toc')->assertJsonPath('data.toc.0.id', 'blog-topic')
            ->assertJsonPath('data.toc.1.id', 'blog-topic-2')->assertJsonPath('data.toc.1.level', 4);
        $blog->update(['body' => $content]);
        $this->getJson('/api/fa/v1/blog/safe-post')->assertOk()->assertJsonPath('data.body', $read->json('data.body'));
    }

    public function test_public_blog_queries_are_bounded_as_the_page_grows(): void
    {
        $category = BlogCategory::create(['name' => 'Journal', 'slug' => 'journal']);
        $related = Blog::create([
            'title' => 'Related', 'slug' => 'related', 'blog_category_id' => $category->id, 'published_at' => now()->subDay(),
        ]);
        $queryCounts = [];
        foreach (range(1, 15) as $index) {
            $blog = Blog::create([
                'title' => "Post $index", 'slug' => "post-$index", 'blog_category_id' => $category->id, 'published_at' => now()->subDay(),
            ]);
            $blog->relatedBlogs()->attach($related->id);
            if ($index !== 1 && $index !== 15) continue;

            DB::enableQueryLog();
            DB::flushQueryLog();
            try {
                $this->getJson('/api/fa/v1/blog?per_page=20')->assertOk()->assertJsonCount($index + 1, 'data.data');
                $queryCounts[] = count(DB::getQueryLog());
            } finally {
                DB::disableQueryLog();
            }
        }
        $this->assertSame($queryCounts[0], $queryCounts[1]);
    }

    public function test_slug_and_delete_redirect_are_transactional(): void
    {
        $this->websiteEditor->givePermissionTo('blog.posts.delete');
        $category = BlogCategory::create(['name' => 'Journal', 'slug' => 'journal']);
        $blog = Blog::create(['title' => 'First', 'slug' => 'first', 'published_at' => now()->subDay(), 'blog_category_id' => $category->id]);
        $url = $this->url('/'.$blog->id);
        $this->putJson($url, ['slug' => 'second'], $this->authHeader())->assertOk();
        $this->assertDatabaseHas('seo_redirects', ['old_url' => '/blog/first', 'new_url' => '/blog/second', 'code' => 308]);
        $this->deleteJson($url, ['redirect_to' => '/blog/first'], $this->authHeader())->assertUnprocessable();
        $this->assertNull($blog->fresh()->deleted_at);
        $this->deleteJson($url, ['redirect_to' => '/blog', 'redirect_code' => 307], $this->authHeader())->assertOk();
        $this->assertSoftDeleted($blog);
        $this->assertDatabaseHas('seo_redirects', ['old_url' => '/blog/second', 'new_url' => '/blog', 'code' => 307]);
        $this->getJson('/api/fa/v1/blog/second')->assertNotFound();
    }

    public function test_edit_permission_does_not_grant_publication(): void
    {
        $this->websiteEditor->removeRole('content-editor');
        $this->websiteEditor->givePermissionTo('blog.posts.update');
        $category = BlogCategory::create(['name' => 'Journal', 'slug' => 'journal']);
        $blog = Blog::create(['title' => 'Draft', 'slug' => 'draft', 'blog_category_id' => $category->id]);
        $url = $this->url('/'.$blog->id);
        $this->putJson($url, ['summary' => 'Edited'], $this->authHeader())->assertOk();
        $this->putJson($url, ['published_at' => now()->subDay()->toDateTimeString()], $this->authHeader())->assertForbidden();
        $this->assertNull($blog->fresh()->published_at);
    }

    public function test_linked_products_reuse_public_visibility_and_keep_admin_order(): void
    {
        $category = BlogCategory::create(['name' => 'Journal', 'slug' => 'journal']);
        $catalog = DB::table('catalog_categories')->insertGetId(['name' => 'Gifts', 'slug' => 'gifts']);
        $model = DB::table('product_models')->insertGetId(['name' => 'Mugs', 'slug' => 'mugs', 'category_id' => $catalog]);
        $products = [];
        foreach (['first', 'hidden', 'last'] as $name) {
            $products[$name] = DB::table('products')->insertGetId([
                'name' => $name, 'slug' => $name, 'product_model_id' => $model, 'published_at' => now()->subDay(),
            ]);
            DB::table('content_translations')->insert([
                'entity_type' => 'product', 'product_id' => $products[$name], 'locale' => 'en',
                'name' => $name, 'slug' => $name, 'status' => $name === 'hidden' ? 'draft' : 'published',
            ]);
        }
        $ids = [$products['last'], $products['hidden'], $products['first']];
        $options = $this->url('/product-options?q=hidden');
        $this->getJson($options)->assertUnauthorized();
        $this->getJson($options, $this->authHeader())->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $products['hidden']);
        $this->postJson($this->url('/'), [
            'title' => 'Gifts', 'locale' => 'en', 'blog_category_id' => $category->id,
            'product_ids' => $ids, 'published_at' => now()->subDay()->toDateTimeString(),
        ], $this->authHeader())->assertCreated()->assertJsonPath('data.product_ids', $ids);
        $this->getJson('/api/en/v1/blog/gifts')->assertOk()->assertJsonCount(2, 'data.products')
            ->assertJsonPath('data.products.0.slug', 'last')->assertJsonPath('data.products.1.slug', 'first');
    }

    public function test_categories_index_returns_success(): void
    {
        $response = $this->getJson($this->url('/categories'), $this->authHeader());
        $response->assertStatus(200);
        $response->assertJsonPath('success', true);
        $response->assertJsonPath('code', 'SUCCESS');
    }

    public function test_category_crud(): void
    {
        $create = $this->postJson($this->url('/categories'), [
            'name' => 'Tech',
            'description' => 'Technology news',
        ], $this->authHeader());
        $create->assertStatus(201);
        $create->assertJsonPath('success', true);
        $create->assertJsonPath('data.name', 'Tech');
        $create->assertJsonPath('data.slug', 'tech');

        $id = $create->json('data.id');
        $show = $this->getJson($this->url("/categories/{$id}"), $this->authHeader());
        $show->assertStatus(200);
        $show->assertJsonPath('data.name', 'Tech');

        $update = $this->putJson($this->url("/categories/{$id}"), [
            'name' => 'Technology',
            'slug' => 'technology',
        ], $this->authHeader());
        $update->assertStatus(200);
        $update->assertJsonPath('data.slug', 'technology');

        $delete = $this->deleteJson($this->url("/categories/{$id}"), [], $this->authHeader());
        $delete->assertStatus(200);
    }

    public function test_tags_index_and_create(): void
    {
        $response = $this->getJson($this->url('/tags'), $this->authHeader());
        $response->assertStatus(200);
        $response->assertJsonPath('success', true);

        $create = $this->postJson($this->url('/tags'), [
            'name' => 'Laravel',
        ], $this->authHeader());
        $create->assertStatus(201);
        $create->assertJsonPath('data.name', 'Laravel');
        $create->assertJsonPath('data.slug', 'laravel');
    }

    public function test_blog_crud_with_category_and_tags(): void
    {
        $category = BlogCategory::create([
            'name' => 'News',
            'slug' => 'news',
            'description' => null,
        ]);
        $tag1 = BlogTag::create(['name' => 'PHP', 'slug' => 'php']);
        $tag2 = BlogTag::create(['name' => 'Backend', 'slug' => 'backend']);

        $create = $this->postJson($this->url('/'), [
            'title' => 'My First Post',
            'summary' => 'A short summary.',
            'blog_category_id' => $category->id,
            'blog_tag_ids' => [$tag1->id, $tag2->id],
            'body' => '<p>Hello world.</p>',
            'published_at' => now()->toDateTimeString(),
        ], $this->authHeader());

        $create->assertStatus(201);
        $create->assertJsonPath('success', true);
        $create->assertJsonPath('data.title', 'My First Post');
        $create->assertJsonPath('data.slug', 'my-first-post');
        $create->assertJsonPath('data.category.id', $category->id);
        $this->assertCount(2, $create->json('data.tags'));
        $this->assertNotNull($create->json('data.published_at'));

        $id = $create->json('data.id');
        $show = $this->getJson($this->url("/{$id}"), $this->authHeader());
        $show->assertStatus(200);
        $show->assertJsonPath('data.body', '<p>Hello world.</p>');

        $update = $this->putJson($this->url("/{$id}"), [
            'title' => 'My Updated Post',
            'slug' => 'my-updated-post',
        ], $this->authHeader());
        $update->assertStatus(200);
        $update->assertJsonPath('data.title', 'My Updated Post');
        $update->assertJsonPath('data.slug', 'my-updated-post');
    }

    public function test_blog_index_filtered_by_category(): void
    {
        $cat = BlogCategory::create(['name' => 'A', 'slug' => 'a', 'description' => null]);
        Blog::create([
            'title' => 'Post 1',
            'slug' => 'post-1',
            'blog_category_id' => $cat->id,
            'summary' => null,
            'body' => null,
        ]);
        $response = $this->getJson($this->url('/?category_id=' . $cat->id), $this->authHeader());
        $response->assertStatus(200);
        $response->assertJsonPath('success', true);
        $this->assertGreaterThanOrEqual(1, count($response->json('data.data')));
    }

    public function test_blog_create_accepts_persian_and_english_titles(): void
    {
        $category = BlogCategory::create([
            'name' => 'French',
            'slug' => 'french',
            'description' => null,
        ]);

        $title = 'زمان آینده ساده در زبان فرانسه (Le futur simple)';
        $create = $this->postJson($this->url('/'), [
            'title' => $title,
            'blog_category_id' => $category->id,
        ], $this->authHeader());

        $create->assertStatus(201);
        $create->assertJsonPath('success', true);
        $create->assertJsonPath('data.title', $title);
        $slug = $create->json('data.slug');
        $this->assertNotEmpty($slug);
        $this->assertStringContainsString('le-futur-simple', $slug);
        $this->assertStringContainsString('فرانسه', $slug);

        $duplicate = $this->postJson($this->url('/'), [
            'title' => $title,
            'blog_category_id' => $category->id,
        ], $this->authHeader());
        $duplicate->assertStatus(201);
        $this->assertNotSame($slug, $duplicate->json('data.slug'));

        $persianOnly = $this->postJson($this->url('/'), [
            'title' => 'زمان آینده ساده در زبان فرانسه',
            'blog_category_id' => $category->id,
        ], $this->authHeader());
        $persianOnly->assertStatus(201);
        $this->assertNotEmpty($persianOnly->json('data.slug'));
        $this->assertNotSame('post', $persianOnly->json('data.slug'));
    }

    public function test_unauthenticated_requests_fail(): void
    {
        $this->getJson($this->url('/categories'))->assertStatus(401);
        $this->getJson($this->url('/'))->assertStatus(401);
    }
}
