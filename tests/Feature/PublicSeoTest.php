<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Models\BlogCategory;
use Tests\TestCase;

class PublicSeoTest extends TestCase
{
    use RefreshDatabase;

    public function test_unpublished_blog_seo_returns_not_found(): void
    {
        $category = BlogCategory::create([
            'name' => 'News',
            'slug' => 'news',
            'description' => null,
        ]);

        Blog::create([
            'title' => 'Draft Post',
            'slug' => 'draft-post',
            'summary' => 'secret summary',
            'body' => 'secret body',
            'blog_category_id' => $category->id,
            'published_at' => null,
        ]);

        $this->getJson('/api/fa/v1/seo?page=blog-post&slug=draft-post')
            ->assertStatus(404)
            ->assertJsonPath('code', 'NOT_FOUND');
    }

    public function test_scheduled_blog_seo_returns_not_found(): void
    {
        $category = BlogCategory::create([
            'name' => 'News',
            'slug' => 'news',
            'description' => null,
        ]);

        Blog::create([
            'title' => 'Later',
            'slug' => 'later-post',
            'summary' => 'not yet',
            'body' => 'not yet',
            'blog_category_id' => $category->id,
            'published_at' => now()->addDay(),
        ]);

        $this->getJson('/api/fa/v1/seo?page=blog-post&slug=later-post')
            ->assertStatus(404);
    }

    public function test_published_blog_seo_is_returned(): void
    {
        $category = BlogCategory::create([
            'name' => 'News',
            'slug' => 'news',
            'description' => null,
        ]);

        Blog::create([
            'title' => 'Live Post',
            'slug' => 'live-post',
            'summary' => 'public summary',
            'body' => 'public body',
            'blog_category_id' => $category->id,
            'published_at' => now()->subDay(),
        ]);

        $this->getJson('/api/fa/v1/seo?page=blog-post&slug=live-post')
            ->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.entity_slug', 'live-post');
    }

    public function test_seo_robots_txt_is_plain_text(): void
    {
        $response = $this->get('/api/fa/v1/seo/robots.txt');
        $response->assertStatus(200);
        $this->assertStringContainsString('text/plain', (string) $response->headers->get('Content-Type'));
        $this->assertStringContainsString('User-agent:', $response->getContent());
    }
}
