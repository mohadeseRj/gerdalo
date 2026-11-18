<?php

namespace Tests\Feature;

/**
 * Blog API feature tests. Require pdo_sqlite (phpunit uses in-memory SQLite by default).
 * Run: php artisan test tests/Feature/BlogApiTest.php
 */
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Modules\Users\Models\User;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Models\BlogCategory;
use Modules\Website\Blog\Models\BlogTag;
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

        return ['Authorization' => 'Bearer ' . $token];
    }

    protected function url(string $path): string
    {
        return '/api/en/v1/website/blog' . $path;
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
