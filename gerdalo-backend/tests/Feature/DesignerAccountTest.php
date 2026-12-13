<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Modules\Auth\Models\EmailVerificationToken;
use Modules\Auth\Notifications\VerifyEmailNotification;
use Modules\Log\Models\LogEntry;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\DesignerTerms;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

class DesignerAccountTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const API = '/api/fa/v1/designer';
    private const ADMIN = '/api/v1/admin/designers';
    private const EMAIL = 'designer@example.test';
    private const PASSWORD = 'Test-design-123';

    private function registration(): array
    {
        return [
            'email' => self::EMAIL, 'first_name' => 'Designer', 'last_name' => 'Fixture',
            'password' => self::PASSWORD, 'password_confirmation' => self::PASSWORD,
        ];
    }

    private function registerDesigner(): User
    {
        Notification::fake();
        $this->postJson(self::API.'/auth/register', $this->registration() + [
            'type' => 'admin', 'role_ids' => ['super-admin'], 'is_active' => true,
            'designer_status' => DesignerAccess::APPROVED, 'email_verified_at' => now()->toDateTimeString(),
        ])->assertCreated()->assertJsonPath('data.status', DesignerAccess::PENDING);
        $user = User::where('email', self::EMAIL)->firstOrFail();
        Notification::assertSentTo($user, VerifyEmailNotification::class, function ($notification) use ($user) {
            return str_contains($notification->toMail($user)->actionUrl, 'account=designer');
        });
        $this->assertSame(['designer'], $user->getRoleNames()->all());
        $this->assertTrue(Hash::check(self::PASSWORD, $user->password));
        $this->assertFalse($user->is_active);
        $this->assertFalse($user->hasVerifiedEmail());

        return $user;
    }

    private function admin(array $permissions): User
    {
        $admin = User::create([
            'first_name' => 'Test', 'last_name' => 'Admin', 'email' => 'admin@example.test',
            'type' => User::TYPE_ADMIN, 'is_active' => true, 'password' => Hash::make(self::PASSWORD),
        ]);
        $admin->markEmailAsVerified();
        $admin->givePermissionTo($permissions);

        return $admin;
    }

    private function designerLogin(array $overrides = [])
    {
        return $this->postJson(self::API.'/auth/login', $overrides + ['email' => self::EMAIL, 'password' => self::PASSWORD]);
    }

    public function test_registration_validation_rejects_duplicate_and_buyer_route_cannot_create_designer(): void
    {
        $this->postJson(self::API.'/auth/register', [])->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'first_name', 'last_name', 'password']);
        $this->postJson('/api/fa/v1/auth/register', $this->registration() + [
            'phone' => '09123456789', 'type' => 'designer',
        ])->assertUnprocessable()->assertJsonValidationErrors('type');
        $this->registerDesigner();
        $this->postJson(self::API.'/auth/register', ['email' => strtoupper(self::EMAIL)] + $this->registration())
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertDatabaseCount('users', 1);
    }

    public function test_real_designer_login_requires_verified_email_and_approval_and_never_grants_admin_access(): void
    {
        $designer = $this->registerDesigner();
        $admin = $this->admin(['designers.view', 'designers.approve']);
        $this->designerLogin()->assertOk()->assertJsonPath('data.status', DesignerAccess::PENDING)
            ->assertJsonMissingPath('data.access_token');
        $invalid = $this->designerLogin(['password' => 'Wrong-123'])->assertUnauthorized()->json();
        $this->designerLogin(['email' => 'unknown@example.test'])->assertUnauthorized()->assertExactJson($invalid);
        $this->designerLogin(['email' => $admin->email])->assertUnauthorized()->assertExactJson($invalid);
        $this->postJson('/api/fa/v1/auth/login', $this->registration())->assertUnauthorized();

        $this->actingAs($admin, 'api')->getJson(self::API.'/terms')->assertForbidden();
        $this->getJson(self::ADMIN.'?q=Fixture&status=pending_review')->assertOk()->assertJsonPath('total', 1);
        $this->postJson(self::ADMIN.'/'.$designer->id.'/approve')->assertOk()->assertJsonPath('data.status', DesignerAccess::APPROVED);
        $this->designerLogin()->assertOk()->assertJsonPath('data.email_verified', false)->assertJsonMissingPath('data.access_token');
        $token = EmailVerificationToken::where('user_id', $designer->id)->value('token');
        $this->postJson('/api/fa/v1/auth/email/verify', ['token' => $token])->assertOk();
        $token = $this->designerLogin()->assertOk()->assertJsonPath('data.user.type', 'designer')->json('data.access_token');
        $this->assertNotEmpty($token);
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson(self::ADMIN)->assertForbidden();
        $this->getJson(self::API.'/terms')->assertOk()->assertJsonPath('data.accepted', false);
        $audit = LogEntry::where('action', 'designer.approve')->sole();
        $this->assertSame($admin->id, $audit->actor_id);
        $this->assertSame($designer->id, $audit->subject_id);
        $this->assertSame(
            ['field' => 'designer_status', 'from' => DesignerAccess::PENDING, 'to' => DesignerAccess::APPROVED],
            $audit->meta['changes'][0],
        );
    }

    public function test_status_permissions_and_rejection_reason(): void
    {
        $designer = $this->registerDesigner();
        $admin = $this->admin(['designers.view']);
        $this->actingAs($admin, 'api');
        foreach (['approve', 'reject', 'disable', 'enable'] as $action) {
            $this->postJson(self::ADMIN.'/'.$designer->id.'/'.$action)->assertForbidden();
        }
        $admin->givePermissionTo('designers.reject');
        $this->postJson(self::ADMIN.'/'.$designer->id.'/reject')->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->postJson(self::ADMIN.'/'.$designer->id.'/reject', ['reason' => 'Portfolio incomplete'])->assertOk();
        $this->designerLogin()->assertOk()->assertJsonPath('data.status', DesignerAccess::REJECTED)
            ->assertJsonPath('data.reason', 'Portfolio incomplete')->assertJsonMissingPath('data.access_token');
        $this->getJson(self::ADMIN.'/'.$designer->id)->assertOk()->assertJsonPath('data.reason', 'Portfolio incomplete');
        $this->assertDatabaseHas('logs', ['actor_id' => $admin->id, 'action' => 'designer.reject']);
    }

    public function test_terms_guard_requires_current_version_and_keeps_history_without_extra_data(): void
    {
        $designer = $this->registerDesigner();
        $designer->forceFill(['designer_status' => DesignerAccess::APPROVED, 'is_active' => true, 'email_verified_at' => now()])->save();
        $this->actingAs($designer, 'api');
        $terms = app(DesignerTerms::class);
        $this->assertStringContainsString('موقت', $terms->current()->body);
        $this->assertThrows(fn () => $terms->ensureCanSubmit($designer), \Symfony\Component\HttpKernel\Exception\HttpException::class);
        $this->postJson(self::API.'/terms', ['version' => 1, 'accepted' => false])->assertUnprocessable();
        $this->postJson(self::API.'/terms', ['version' => 1, 'accepted' => true, 'ip' => '192.0.2.1'])
            ->assertOk()->assertJsonPath('data.accepted', true)->assertJsonPath('data.latest_acceptance.version', 1);
        $terms->ensureCanSubmit($designer);
        $this->postJson(self::API.'/terms', ['version' => 1, 'accepted' => true])->assertOk();
        $this->assertDatabaseCount('designer_terms_acceptances', 1);
        $this->assertDatabaseMissing('logs', ['request_route_name' => 'designer.terms.accept']);
        DB::table('designer_terms_versions')->insert(['version' => 2, 'body' => 'New terms', 'effective_at' => now()->addDay()]);
        $this->travel(2)->days();
        $this->assertThrows(fn () => $terms->ensureCanSubmit($designer), \Symfony\Component\HttpKernel\Exception\HttpException::class);
        $this->postJson(self::API.'/terms', ['version' => 1, 'accepted' => true])->assertUnprocessable();
        $this->postJson(self::API.'/terms', ['version' => 2, 'accepted' => true])->assertOk();
        $terms->ensureCanSubmit($designer);
        $this->assertDatabaseCount('designer_terms_acceptances', 2);
    }

    public function test_disabling_and_reenabling_changes_only_purchasability(): void
    {
        $designer = $this->registerDesigner();
        $designer->forceFill(['designer_status' => DesignerAccess::APPROVED, 'is_active' => true, 'email_verified_at' => now()])->save();
        $this->actingAs($this->admin(['designers.disable', 'designers.enable']), 'api');
        $category = DB::table('catalog_categories')->insertGetId(['name' => 'Tops', 'slug' => 'tops']);
        $model = DB::table('product_models')->insertGetId(['name' => 'Tee', 'slug' => 'tee', 'category_id' => $category]);
        DB::table('catalog_variants')->insert(['product_model_id' => $model, 'sku' => 'TEE', 'stock' => 2, 'price_toman' => 100]);
        $product = DB::table('products')->insertGetId([
            'product_model_id' => $model, 'designer_id' => $designer->id, 'name' => 'Tee', 'slug' => 'tee', 'published_at' => now()->subDay(),
        ]);
        $this->publishProductFixture($product);
        $this->getJson('/api/v1/products/tee')->assertOk()->assertJsonPath('is_purchasable', true);
        $this->postJson(self::ADMIN.'/'.$designer->id.'/disable')->assertOk();
        $this->designerLogin()->assertJsonPath('data.status', DesignerAccess::DISABLED)->assertJsonMissingPath('data.access_token');
        $this->actingAs($designer->fresh(), 'api')->getJson(self::API.'/terms')->assertForbidden();
        $this->getJson('/api/v1/products/tee')->assertOk()->assertJsonPath('is_purchasable', false)
            ->assertJsonPath('variants.0.is_purchasable', false)->assertJsonPath('variants.0.stock', 2);
        $this->getJson('/api/v1/products')->assertJsonPath('data.0.is_purchasable', false);
        $admin = User::where('email', 'admin@example.test')->firstOrFail();
        $this->actingAs($admin, 'api')->postJson(self::ADMIN.'/'.$designer->id.'/enable')->assertOk();
        $this->getJson('/api/v1/products/tee')->assertOk()->assertJsonPath('is_purchasable', true);
        $this->assertDatabaseHas('products', ['id' => $product, 'designer_id' => $designer->id]);
    }

    public function test_public_auth_endpoints_are_rate_limited_independently(): void
    {
        foreach (range(1, 5) as $attempt) {
            $this->postJson(self::API.'/auth/register', [])->assertUnprocessable();
        }
        $this->postJson(self::API.'/auth/register', [])->assertStatus(429);
        foreach (range(1, 12) as $attempt) {
            $this->postJson(self::API.'/auth/login', [])->assertUnprocessable();
        }
        $this->postJson(self::API.'/auth/login', [])->assertStatus(429);
    }
}
