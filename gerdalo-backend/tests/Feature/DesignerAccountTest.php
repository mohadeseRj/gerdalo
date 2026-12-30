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
    use \Tests\SellerApplicationFixtures;

    private const API = '/api/fa/v1/designer';
    private const ADMIN = '/api/v1/admin/designers';
    private const APPLICATION = '/api/fa/v1/account/seller-application';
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
        $user = User::create([
            'email' => self::EMAIL, 'first_name' => 'Designer', 'last_name' => 'Fixture',
            'type' => User::TYPE_DESIGNER, 'is_active' => true, 'password' => Hash::make(self::PASSWORD),
            'phone' => '09123456789',
        ]);
        $user->forceFill(['designer_status' => DesignerAccess::PENDING])->save();
        $user->assignRole(User::TYPE_DESIGNER);
        $user->sendEmailVerificationNotification();
        Notification::assertSentTo($user, VerifyEmailNotification::class, function ($notification) use ($user) {
            return str_contains($notification->toMail($user)->actionUrl, 'account=designer');
        });
        $this->assertSame(['designer'], $user->getRoleNames()->all());
        $this->assertTrue(Hash::check(self::PASSWORD, $user->password));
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

    private function designerLogin()
    {
        config(['services.marketplace_sms' => 'local']);
        $phone = '09123456789';
        $this->travel(61)->seconds();
        $this->postJson('/api/fa/v1/auth/otp/send', compact('phone'))->assertOk();
        $otp = cache('local-sms:'.hash('sha256', $phone));

        return $this->postJson('/api/fa/v1/auth/otp/verify', compact('phone', 'otp'));
    }

    public function test_support_can_erase_a_closed_account_without_losing_order_records(): void
    {
        $buyer = User::create(['type' => 'customer', 'first_name' => 'Sample', 'last_name' => 'Test',
            'phone' => '09123456789', 'password' => bcrypt('sample')]);
        $admin = $this->admin(['panel.users.view', 'panel.users.update']);
        $this->actingAs($admin, 'api');
        $url = '/api/v1/admin/users/'.$buyer->id;
        $this->getJson($url)->assertOk()->assertJsonPath('data.phone', $buyer->phone);
        $this->postJson($url.'/login')->assertNotFound();
        $order = \Modules\Users\Models\Order::forceCreate(['user_id' => $buyer->id, 'status' => 'paid',
            'total_toman' => 1200, 'snapshot' => ['recipient' => ['phone' => $buyer->phone], 'amount' => 1200]]);
        $this->postJson($url.'/delete', ['reason' => 'درخواست کاربر'])->assertConflict();
        $order->forceFill(['status' => 'delivered'])->save();
        $this->postJson($url.'/delete', ['reason' => 'درخواست کاربر'])->assertOk();
        $this->assertSoftDeleted('users', ['id' => $buyer->id, 'phone' => null]);
        $this->assertSame(['amount' => 1200], $order->fresh()->snapshot);
        $this->assertSame(1200, $order->fresh()->total_toman);
    }

    public function test_public_password_registration_urls_are_removed(): void
    {
        $this->postJson(self::API.'/auth/register')->assertNotFound();
        $this->postJson('/api/fa/v1/auth/register')->assertNotFound();
        $this->assertDatabaseCount('users', 0);
    }


    public function test_legacy_designer_can_sign_in_before_seller_approval_or_email_verification(): void
    {
        $designer = $this->registerDesigner();
        $admin = $this->admin(['designers.view', 'designers.approve']);
        $this->designerLogin()->assertOk()->assertJsonPath('data.user.can_sell', false);
        $this->postJson(self::API.'/auth/login', $this->registration())->assertForbidden();
        $this->postJson('/api/fa/v1/auth/login', $this->registration())->assertForbidden();

        $this->actingAs($admin, 'api')->getJson(self::API.'/terms')->assertForbidden();
        $this->getJson(self::ADMIN.'?q=Fixture&status=pending_review')->assertOk()->assertJsonPath('total', 1);
        $this->postJson(self::ADMIN.'/'.$designer->id.'/approve')->assertOk()->assertJsonPath('data.status', DesignerAccess::APPROVED);
        $this->designerLogin()->assertOk()->assertJsonPath('data.user.can_sell', false);
        $token = EmailVerificationToken::where('user_id', $designer->id)->value('token');
        $this->postJson('/api/fa/v1/auth/email/verify', ['token' => $token])->assertOk();
        $token = $this->designerLogin()->assertOk()->assertJsonPath('data.user.can_sell', true)->json('data.access_token');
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
        $this->getJson(self::ADMIN.'/'.$designer->id)->assertOk()->assertJsonPath('data.reason', 'Portfolio incomplete');
        $this->actingAs($designer->fresh(), 'api')->getJson(self::APPLICATION)->assertOk()
            ->assertJsonPath('data.reason', 'Portfolio incomplete')->assertJsonPath('data.level', 1);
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

    public function test_disabling_hides_products_and_reenabling_restores_the_original_listing(): void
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
        $this->designerLogin()->assertOk()->assertJsonPath('data.user.can_sell', false);
        $this->actingAs($designer->fresh(), 'api')->getJson(self::API.'/terms')->assertForbidden();
        $this->getJson('/api/v1/products/tee')->assertNotFound();
        $this->getJson('/api/v1/products')->assertOk()->assertJsonCount(0, 'data');
        $this->assertDatabaseHas('catalog_variants', ['stock' => 2, 'sku' => 'TEE']);
        $admin = User::where('email', 'admin@example.test')->firstOrFail();
        $this->actingAs($admin, 'api')->postJson(self::ADMIN.'/'.$designer->id.'/enable')->assertOk();
        $this->getJson('/api/v1/products/tee')->assertOk()->assertJsonPath('is_purchasable', true);
        $this->assertDatabaseHas('products', ['id' => $product, 'designer_id' => $designer->id]);
    }

    public function test_customer_revises_rejected_application_and_keeps_same_account_when_seller_access_changes(): void
    {
        $credentials = ['phone' => '09123456789', 'password' => self::PASSWORD];
        $buyer = User::query()->create([
            'phone' => $credentials['phone'],
            'password' => Hash::make(self::PASSWORD),
            'first_name' => 'Buyer',
            'last_name' => 'Fixture',
            'type' => User::TYPE_CUSTOMER,
        ]);
        $admin = $this->admin(['designers.view', 'designers.approve', 'designers.reject', 'designers.disable', 'panel.identity.view', 'panel.iban.view']);
        $review = self::ADMIN.'/'.$buyer->id;

        $this->getJson(self::APPLICATION)->assertUnauthorized();
        $this->actingAs($buyer, 'api')->getJson(self::API.'/terms')->assertForbidden();
        $body = $this->sellerSubmission($buyer);
        $this->postJson(self::APPLICATION.'/submit', ['fields' => ['samples' => ['file:///local']] + $body['fields']] + $body)
            ->assertUnprocessable()->assertJsonValidationErrors('samples.0');
        $this->getJson(self::APPLICATION)->assertOk()->assertJsonPath('data.required_identity', ['national_id']);
        $this->postJson(self::APPLICATION.'/submit', ['fields' => ['national_id' => null] + $body['fields']] + $body)->assertUnprocessable()->assertJsonValidationErrors('national_id');
        $this->assertNull($buyer->fresh()->designer_status);
        $this->postJson(self::APPLICATION.'/submit', $body + ['status' => 'approved'])->assertCreated();
        $this->actingAs($buyer->fresh(), 'api')->getJson(self::APPLICATION)->assertOk()->assertJsonPath('data.required_identity', [])
            ->assertJsonPath('data.level', 1)->assertJsonPath('data.status', DesignerAccess::PENDING);
        $firstId = $buyer->fresh()->designer_application['id'];
        $this->postJson(self::APPLICATION.'/submit', $body)->assertConflict();
        $this->postJson($review.'/approve', ['application_id' => $firstId])->assertForbidden();

        $this->actingAs($admin, 'api')->getJson($review)->assertOk()->assertJsonPath('data.application.artist', $body['fields']['artist']);
        $this->postJson($review.'/reject', ['application_id' => $firstId])->assertUnprocessable();
        $this->postJson($review.'/reject', ['application_id' => $firstId, 'reason' => 'Add a sample'])->assertOk();
        $this->actingAs($buyer->fresh(), 'api')->getJson(self::APPLICATION)->assertOk()->assertJsonPath('data.reason', 'Add a sample');
        $body['revision'] = $this->getJson(self::APPLICATION.'/form')->assertOk()->json('revision');
        $body['fields']['samples'] = ['https://example.test/work'];
        $this->postJson(self::APPLICATION.'/submit', $body)->assertCreated()->assertJsonPath('reason', null);
        $secondId = $buyer->fresh()->designer_application['id'];

        $this->actingAs($admin, 'api')->postJson($review.'/approve', ['application_id' => $firstId])->assertConflict();
        $this->postJson($review.'/approve', ['application_id' => $secondId])->assertOk();
        $this->actingAs($buyer->fresh(), 'api')->getJson(self::APPLICATION)->assertOk()->assertJsonPath('data.level', 2);
        $this->getJson(self::API.'/terms')->assertOk();
        $this->postJson('/api/fa/v1/auth/login', $credentials)->assertForbidden();
        $this->designerLogin()->assertOk()
            ->assertJsonPath('data.user.id', $buyer->id)->assertJsonPath('data.user.type', 'customer')->assertJsonPath('data.user.can_sell', true);

        $this->actingAs($admin, 'api')->postJson($review.'/disable')->assertOk();
        $this->actingAs($buyer->fresh(), 'api')->getJson(self::API.'/terms')->assertForbidden();
        $this->getJson(self::APPLICATION)->assertOk()->assertJsonPath('data.level', 1);
        $this->designerLogin()->assertOk()
            ->assertJsonPath('data.user.id', $buyer->id)->assertJsonPath('data.user.can_sell', false);
    }
}
