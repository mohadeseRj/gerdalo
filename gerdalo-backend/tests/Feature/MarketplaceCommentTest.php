<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Modules\Users\Models\User;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Models\BlogCategory;
use Modules\Website\Blog\Models\BlogComment;
use Tests\TestCase;

final class MarketplaceCommentTest extends TestCase
{
    use RefreshDatabase;

    private const COMMENTS = '/api/fa/v1/account/comments';

    public function test_account_history_tracks_signed_in_comments_and_replies_without_claiming_guest_posts(): void
    {
        $fixture = [
            'first_name' => 'Comment', 'last_name' => 'Fixture',
            'password' => Hash::make('Comment-fixture-123'), 'is_active' => true,
        ];
        $owner = User::create(['type' => User::TYPE_CUSTOMER, 'email' => 'owner@example.test'] + $fixture);
        $other = User::create(['type' => User::TYPE_CUSTOMER] + $fixture);
        $article = $this->publish('comment-article', 'fa');
        $english = $this->publish('english-comment-article', 'en');
        $payload = ['blog_id' => $article->id, 'name' => 'Commenter', 'body' => '<p>First line<br />Second &amp; third</p>'];

        $this->getJson(self::COMMENTS)->assertUnauthorized();
        $guest = $this->postJson('/api/fa/v1/blog/comments', $payload + [
            'email' => $owner->email, 'user_id' => $owner->id,
        ])->assertCreated()->json('data.id');
        $this->assertDatabaseHas('blog_comments', ['id' => $guest, 'user_id' => null]);
        BlogComment::findOrFail($guest)->update(['status' => BlogComment::STATUS_APPROVED]);

        $token = auth('api')->login($owner);
        $this->app['auth']->forgetGuards();
        $root = $this->withToken($token)->postJson('/api/fa/v1/blog/comments', $payload + ['user_id' => $other->id])
            ->assertCreated()->json('data.id');
        $this->assertDatabaseHas('blog_comments', ['id' => $root, 'user_id' => $owner->id, 'status' => BlogComment::STATUS_PENDING]);
        $reply = $this->postJson('/api/fa/v1/blog/comments', $payload + ['parent_id' => $guest])
            ->assertCreated()->json('data.id');
        BlogComment::findOrFail($reply)->update(['status' => BlogComment::STATUS_REJECTED]);
        $this->postJson('/api/en/v1/blog/comments', array_replace($payload, ['blog_id' => $english->id]))->assertCreated();

        $history = $this->getJson(self::COMMENTS.'?user_id='.$other->id)->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.blog.locale', 'en')
            ->assertJsonPath('data.1.id', $reply)->assertJsonPath('data.1.is_reply', true)
            ->assertJsonPath('data.1.status', BlogComment::STATUS_REJECTED)
            ->assertJsonPath('data.2.id', $root)->assertJsonPath('data.2.is_reply', false)
            ->assertJsonPath('data.2.body', "First line\nSecond & third")
            ->assertJsonMissingPath('data.2.email');
        $this->assertNotContains($guest, array_column($history->json('data'), 'id'));

        $english->update(['published_at' => null]);
        $this->getJson(self::COMMENTS)->assertOk()->assertJsonCount(3, 'data')->assertJsonPath('data.0.blog', null);
        $this->app['auth']->forgetGuards();
        $this->withoutHeader('Authorization')->actingAs($other, 'api')->getJson(self::COMMENTS)
            ->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_invalid_bearer_token_does_not_save_a_comment_as_guest(): void
    {
        $article = $this->publish('invalid-token-comment-article', 'fa');
        $this->withToken('invalid.token.value')->postJson('/api/fa/v1/blog/comments', [
            'blog_id' => $article->id, 'name' => 'Commenter', 'body' => '<p>Should not be stored</p>',
        ])->assertUnauthorized();
        $this->assertDatabaseCount('blog_comments', 0);
    }

    private function publish(string $slug, string $locale): Blog
    {
        $category = BlogCategory::firstOrCreate(['slug' => 'comment-fixture-category'], ['name' => 'Comment fixture']);

        return Blog::create([
            'title' => $slug, 'slug' => $slug, 'locale' => $locale, 'summary' => 'Test article summary',
            'body' => '<p>Test article</p>', 'published_at' => now()->subDay(), 'blog_category_id' => $category->id,
        ]);
    }
}
