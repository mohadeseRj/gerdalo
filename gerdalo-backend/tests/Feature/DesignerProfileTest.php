<?php

namespace Tests\Feature;

use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Modules\Auth\Notifications\PasswordChangeCodeNotification;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Tests\PublishesCatalogFixtures;
use Tests\Support\CreatesPanelAccounts;
use Tests\TestCase;

class DesignerProfileTest extends TestCase
{
    use CreatesPanelAccounts, PublishesCatalogFixtures, RefreshDatabase;

    private const API = '/api/fa/v1/designer';
    private const PASSWORD = 'Fixture-password-12';

    private function user(string $suffix, string $type = User::TYPE_DESIGNER, string $status = DesignerAccess::APPROVED): User
    {
        return $this->panelAccount([
            'last_name' => $suffix, 'email' => "$suffix@example.test", 'password' => Hash::make(self::PASSWORD),
            'type' => $type, 'is_active' => $status === DesignerAccess::APPROVED,
        ], $type === User::TYPE_DESIGNER ? $status : null)->refresh();
    }

    private function admin(array $permissions): User
    {
        $admin = $this->user('operator', User::TYPE_ADMIN);
        $admin->givePermissionTo($permissions);
        $this->actingAs($admin, 'api');

        return $admin;
    }

    private function translation(User $designer, string $locale, string $slug, string $status = 'published', $date = null): void
    {
        $designer->translations()->create([
            'entity_type' => 'designer', 'locale' => $locale, 'name' => ucfirst($slug), 'slug' => $slug,
            'description' => '<p>Bio with <strong>formatting</strong></p>', 'status' => $status, 'published_at' => $date,
        ]);
    }

    private function product(User $designer, string $slug, array $fields = []): int
    {
        $id = DB::table('products')->insertGetId($fields + [
            'designer_id' => $designer->id, 'slug' => $slug, 'name' => ucfirst($slug), 'published_at' => now()->subDay(),
        ]);
        $this->publishProductFixture($id);

        return $id;
    }

    public function test_designer_profile_is_self_scoped_and_validates_persian_and_html(): void
    {
        $one = $this->user('one');
        $two = $this->user('two');
        $two->update(['phone' => '09123456780']);
        $this->actingAs($one, 'api');
        $this->getJson(self::API.'/profile?designer_id='.$two->id)->assertOk()->assertJsonPath('data.phone', null)
            ->assertJsonPath('data.translations.fa.name', 'Fixture one');
        $this->putJson(self::API.'/profile/'.$two->id, [])->assertNotFound();
        $this->putJson('/api/v1/admin/designers/'.$two->id.'/profile')->assertForbidden();
        $base = ['phone' => '09123456781', 'version' => 1];
        foreach (['<script>alert(1)</script>', '<p>&nbsp;</p>'] as $invalid) {
            $this->putJson(self::API.'/profile', $base + ['translations' => ['fa' => ['name' => 'نام فارسی', 'description' => $invalid]]])
                ->assertUnprocessable()->assertJsonValidationErrors('translations.fa.description');
        }
        $this->putJson(self::API.'/profile', $base + ['translations' => [
            'fa' => ['name' => 'نام فارسی', 'description' => '<p>متن</p>', 'status' => 'published'],
        ]])->assertUnprocessable();
        $request = $base + [
            'designer_id' => $two->id, 'translations' => [
                'fa' => ['name' => 'نام فارسی', 'description' => '<p style="color:red"><strong>متن</strong></p>'],
                'en' => ['name' => 'English name', 'description' => '<p>English bio</p>'],
            ],
        ];
        $response = $this->putJson(self::API.'/profile', $request)->assertOk()
            ->assertJsonPath('data.translations.fa.description', '<p><strong>متن</strong></p>')
            ->assertJsonPath('data.translations.en.slug', 'english-name-'.$one->id)
            ->assertJsonPath('data.translations.en.status', 'draft')
            ->assertJsonPath('data.phone', '09123456781')->assertJsonPath('data.version', 2);
        $this->admin(['panel.reviews.view']);
        $this->getJson('/api/v1/admin/reviews/profile/'.$one->id)->assertOk()
            ->assertJsonPath('proposed.names.fa', 'نام فارسی')->assertJsonPath('proposed.names.en', 'English name');
        $this->actingAs($one, 'api');
        $this->getJson('/api/v1/designers/'.$response->json('data.translations.fa.slug'))->assertNotFound();
        $this->putJson(self::API.'/profile', $request)->assertConflict();
        $this->assertSame('09123456780', $two->fresh()->phone);
        $this->assertSame(0, $two->translations()->count());
    }

    public function test_public_profile_uses_language_publication_and_visibility_without_contact_leaks(): void
    {
        $owner = $this->user('author');
        $owner->update(['phone' => '09123456789', 'phone_visible' => true]);
        $other = $this->user('other');
        $this->translation($owner, 'fa', 'fa-author');
        $this->translation($owner, 'en', 'en-author', date: now()->addDay());
        $this->product($owner, 'persian-visible');
        $this->product($owner, 'hidden-draft', ['status' => 'draft']);
        $this->product($owner, 'future', ['published_at' => now()->addDay()]);
        $this->product($other, 'other-product');
        $public = $this->getJson('/api/v1/designers/fa-author')->assertOk()
            ->assertJsonPath('data.profile.description', '<p>Bio with <strong>formatting</strong></p>')
            ->assertJsonPath('data.totals.products', 1)
            ->assertJsonMissingPath('data.profile.phone')->assertJsonMissingPath('data.profile.email')
            ->assertJsonPath('data.locales.en', 'fa-author');
        $this->assertStringNotContainsString($owner->phone, $public->getContent());
        $this->assertStringNotContainsString($owner->email, $public->getContent());
        $this->getJson('/api/fa/v1/users/profile/'.$owner->id)->assertOk()
            ->assertJsonMissingPath('data.phone')->assertJsonMissingPath('data.email');
        $buyer = $this->user('buyer-profile', User::TYPE_CUSTOMER);
        $buyer->forceFill(['phone' => '09121112233'])->save();
        $this->getJson('/api/fa/v1/users/profile/'.$buyer->id)->assertOk()
            ->assertJsonMissingPath('data.phone')->assertJsonMissingPath('data.email');
        $this->getJson('/api/v1/designers/fa-author/works?tab=products')->assertOk()
            ->assertJsonPath('data.total', 1)->assertJsonPath('data.data.0.slug', 'persian-visible');
        foreach (['/en-author?locale=en', '/fa-author?locale=de'] as $path) {
            $this->getJson('/api/v1/designers'.$path)->assertNotFound();
        }
        // Without an English introduction the artist name stays and the biography is hidden (F-442).
        $this->getJson('/api/v1/designers/fa-author?locale=en')->assertOk()
            ->assertJsonPath('data.profile.name', 'Fa-author')->assertJsonPath('data.profile.description', null);
        $owner->translations()->where('locale', 'en')->update(['published_at' => now()->subMinute()]);
        $this->getJson('/api/v1/designers/en-author?locale=en')->assertOk()
            ->assertJsonPath('data.locales.fa', 'fa-author')->assertJsonPath('data.totals.products', 0);

        foreach ([DesignerAccess::PENDING, DesignerAccess::REJECTED] as $status) {
            $owner->forceFill(['designer_status' => $status, 'is_active' => false])->save();
            $this->getJson('/api/v1/designers/fa-author')->assertNotFound();
        }
        $owner->forceFill(['designer_status' => DesignerAccess::DISABLED])->save();
        // A stopped designer and an inactive account have no page (F-442).
        $this->getJson('/api/v1/designers/fa-author')->assertNotFound();
        $owner->forceFill(['designer_status' => DesignerAccess::APPROVED, 'is_active' => false])->save();
        $this->getJson('/api/v1/designers/fa-author')->assertNotFound();
        $owner->forceFill(['is_active' => true])->save();
        $this->getJson('/api/v1/designers/fa-author')->assertOk()->assertJsonPath('data.totals.products', 1);
        DB::table('languages')->where('code', 'en')->update(['is_active' => false]);
        $this->getJson('/api/v1/designers/en-author?locale=en')->assertNotFound();
    }

    public function test_admin_edits_and_publishes_languages_separately_and_self_edit_keeps_live_language_until_review(): void
    {
        $owner = $this->user('studio');
        $this->translation($owner, 'fa', 'persian-profile');
        $this->translation($owner, 'en', 'english-profile', 'draft');
        $admin = $this->admin(['designers.view', 'designers.profile.update']);
        $url = '/api/v1/admin/designers/'.$owner->id.'/profile';
        $english = [
            'name' => 'Renamed in English', 'slug' => 'english-profile', 'description' => '<p><em>New biography</em></p>',
        ];
        $this->putJson($url, ['version' => 1, 'translations' => ['en' => $english]])->assertOk()
            ->assertJsonPath('data.translations.en.status', 'draft');
        $published = ['version' => 2, 'translations' => ['en' => ['status' => 'published']]];
        $this->putJson($url, $published)->assertForbidden();
        $admin->givePermissionTo('designers.profile.publish');
        $this->putJson($url, ['version' => 2, 'translations' => ['en' => ['description' => '<p>&nbsp;</p>', 'status' => 'published']]])
            ->assertUnprocessable()->assertJsonValidationErrors('translations.en.description');
        $this->putJson($url, $published)->assertOk()->assertJsonPath('data.translations.en.status', 'published');
        $this->getJson('/api/v1/designers/english-profile?locale=en')->assertOk()
            ->assertJsonPath('data.profile.name', $english['name'])->assertJsonPath('data.profile.description', $english['description']);
        $this->assertDatabaseHas('logs', ['action' => 'translation.published', 'actor_id' => $admin->id, 'subject_id' => $owner->id]);
        $this->actingAs($owner, 'api')->putJson(self::API.'/profile', [
            'version' => 3, 'phone' => null, 'translations' => ['fa' => ['name' => 'نام تازه']],
        ])->assertOk()->assertJsonPath('data.translations.fa.status', 'draft')
            ->assertJsonPath('data.translations.en.status', 'published');
        $this->getJson('/api/v1/designers/persian-profile')->assertOk()
            ->assertJsonPath('data.profile.name', 'Persian-profile');
        $this->getJson('/api/v1/designers/english-profile?locale=en')->assertOk();
    }

    public function test_profile_rejects_links_and_keeps_the_approved_biography_live_until_approval(): void
    {
        $owner = $this->user('author');
        $this->translation($owner, 'fa', 'public-author');
        $owner->forceFill(['artist_links' => ['https://example.test/old']])->save();
        $this->actingAs($owner, 'api')->putJson(self::API.'/profile', [
            'version' => 1, 'phone' => null, 'translations' => [],
            'links' => ['https://example.test/new'],
        ])->assertUnprocessable()->assertJsonValidationErrors('links');
        $this->actingAs($owner, 'api')->putJson(self::API.'/profile', [
            'version' => 1, 'phone' => null, 'translations' => ['fa' => ['description' => '<p><a href="https://example.test">معرفی تازه</a></p>']],
        ])->assertOk()->assertJsonMissingPath('data.links')->assertJsonPath('data.review', 'pending')->assertJsonPath('data.published_slug', 'public-author');
        $this->getJson('/api/v1/designers/public-author')->assertOk()
            ->assertJsonPath('data.profile.description', '<p>Bio with <strong>formatting</strong></p>')
            ->assertJsonMissingPath('data.profile.links');
        $this->admin(['panel.reviews.view', 'panel.reviews.approve']);
        $this->postJson('/api/v1/admin/reviews/profile/'.$owner->id, ['action' => 'approve', 'version' => 2])->assertOk();
        $this->getJson('/api/v1/designers/public-author')->assertOk()
            ->assertJsonPath('data.profile.description', '<p>معرفی تازه</p>')
            ->assertJsonMissingPath('data.profile.links');
        $this->assertSame(['https://example.test/old'], $owner->fresh()->artist_links);
    }

    public function test_studio_queue_reviews_profiles_and_refuses_a_stale_decision(): void
    {
        $owner = $this->user('review');
        $this->translation($owner, 'fa', 'persian-profile');
        $this->actingAs($owner, 'api')->putJson(self::API.'/profile', [
            'version' => 1, 'phone' => null, 'translations' => ['fa' => ['name' => 'نام تازه']],
        ])->assertOk();
        $admin = $this->admin(['panel.reviews.view', 'panel.reviews.approve']);

        $queue = '/api/v1/admin/reviews/profile/'.$owner->id;
        $this->getJson('/api/v1/admin/reviews/studio')->assertOk()->assertJsonPath('data.0.kind', 'profile');
        $this->getJson($queue)->assertOk()->assertJsonPath('proposed.names.fa', 'نام تازه')
            ->assertJsonPath('published.names.fa', 'Persian-profile');
        $this->postJson($queue, ['action' => 'changes', 'version' => 2])->assertUnprocessable();
        $this->postJson($queue, ['action' => 'changes', 'version' => 2, 'reason' => 'اصلاح نام'])->assertOk();
        $this->getJson('/api/v1/designers/persian-profile')->assertOk();
        $this->actingAs($owner, 'api')->putJson(self::API.'/profile', [
            'version' => 3, 'phone' => null, 'translations' => ['fa' => ['name' => 'نام اصلاح‌شده']],
        ])->assertOk();
        $this->actingAs($admin, 'api')->postJson($queue, ['action' => 'approve', 'version' => 2])->assertConflict();
        $this->postJson($queue, ['action' => 'approve', 'version' => 4])->assertOk();
        $this->getJson('/api/v1/designers/persian-profile')->assertOk()
            ->assertJsonPath('data.profile.name', 'نام اصلاح‌شده');
    }

    public function test_dashboard_counts_only_owned_visible_products_and_catalog_admin_can_filter_by_owner(): void
    {
        $this->seed(\Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder::class);
        $owner = $this->user('owner');
        $other = $this->user('other');
        $this->actingAs($owner, 'api')->getJson(self::API.'/dashboard')->assertOk()->assertJsonPath('data.total', 0);
        $published = $this->product($owner, 'public');
        $this->product($owner, 'draft', ['status' => 'draft']);
        $untranslated = $this->product($owner, 'untranslated');
        DB::table('content_translations')->where('product_id', $untranslated)->update(['status' => 'draft']);
        $this->product($other, 'another');
        DB::table('content_translations')->insert([
            'entity_type' => 'product', 'product_id' => $published, 'locale' => 'en',
            'name' => 'Public', 'slug' => 'public-en', 'status' => 'published',
        ]);
        $this->getJson(self::API.'/dashboard?designer_id='.$other->id)->assertOk()->assertExactJson(['data' => [
            'total' => 3, 'published' => 1, 'draft' => 0, 'pending_review' => 0, 'approved' => 0, 'rejected' => 0,
        ]]);
        $this->admin(['catalog.products.view']);
        $this->getJson(self::API.'/dashboard')->assertForbidden();
        $this->getJson('/api/v1/admin/catalog/products?designer_id='.$owner->id)->assertOk()->assertJsonPath('products.total', 3);
    }

    public function test_avatar_and_password_changes_reuse_existing_controls_for_current_user(): void
    {
        Storage::fake('public');
        Notification::fake();
        $one = $this->user('one');
        $two = $this->user('two');
        $this->actingAs($one, 'api');
        $this->postJson('/api/fa/v1/users/avatar', ['avatar' => UploadedFile::fake()->image('small.png', 10, 10)])
            ->assertUnprocessable()->assertJsonValidationErrors('avatar');
        $this->postJson('/api/fa/v1/users/avatar', ['avatar' => UploadedFile::fake()->image('avatar.png', 150, 150), 'user_id' => $two->id])
            ->assertCreated()->assertJsonPath('data.avatar.width', 400);
        $this->assertNull($one->fresh()->avatar_id);
        $this->assertDatabaseHas('designer_profile_reviews', ['id' => $one->id, 'status' => 'pending']);
        $this->assertNull($two->fresh()->avatar_id);
        $this->getJson(self::API.'/profile')->assertOk()->assertJsonPath('data.avatar.width', 400);
        $this->deleteJson('/api/fa/v1/users/avatar')->assertOk();
        $this->getJson(self::API.'/profile')->assertOk()->assertJsonPath('data.avatar', null);
        $this->assertNull($one->fresh()->avatar_id);

        $this->postJson('/api/fa/v1/auth/password/request-code')->assertOk();
        $code = Notification::sent($one, PasswordChangeCodeNotification::class)->sole()->code;
        $this->postJson('/api/fa/v1/auth/password/change', [
            'current_password' => self::PASSWORD, 'password' => 'Changed-fixture-123',
            'password_confirmation' => 'Changed-fixture-123', 'code' => $code, 'user_id' => $two->id,
        ])->assertOk();
        $this->assertTrue(Hash::check('Changed-fixture-123', $one->fresh()->password));
        $this->assertTrue(Hash::check(self::PASSWORD, $two->fresh()->password));
    }

    public function test_shared_translation_constraint_rejects_multiple_owners(): void
    {
        $owner = $this->user('one');
        $product = $this->product($owner, 'test');
        $this->expectException(QueryException::class);
        DB::table('content_translations')->insert([
            'entity_type' => 'designer', 'designer_id' => $owner->id, 'product_id' => $product,
            'locale' => 'en', 'slug' => 'mixed-owner',
        ]);
    }
}
