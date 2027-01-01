<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Modules\Auth\Models\Role;
use Modules\Auth\Support\PanelMobile;
use Modules\Log\Models\LogEntry;
use Modules\Users\Models\User;
use Tests\TestCase;

final class PanelAccessTest extends TestCase
{
    use RefreshDatabase;

    private const LOGIN = '/api/fa/v1/auth/panel/login';
    private const ADMIN = '/api/fa/v1/website/admins';
    private const PASSWORD = 'LocalTestPassword42';

    public function test_demo_code_never_replaces_panel_password(): void
    {
        $this->app->instance('env', 'local');
        Http::preventStrayRequests();
        Http::fake();
        config(['services.sms_demo_code' => '042681']);
        $user = $this->admin('09120000004');
        $credentials = ['phone' => $user->phone, 'password' => self::PASSWORD];
        $code = ['phone' => $user->phone, 'code' => config('services.sms_demo_code')];
        $this->postJson(self::LOGIN, $code)->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->postJson(self::LOGIN, $code + ['password' => $code['code']])->assertUnauthorized();
        $this->assertDatabaseCount('panel_sessions', 0);
        $this->postJson(self::LOGIN, $credentials)->assertOk()
            ->assertJsonStructure(['data' => ['access_token']]);
        $this->assertDatabaseCount('panel_sessions', 1);
        Http::assertNothingSent();
    }

    public function test_demo_mode_outside_local_needs_password_and_demo_code(): void
    {
        Http::preventStrayRequests();
        config(['services.sms_demo_code' => '042681']);
        $user = $this->admin('09120000004');
        $credentials = ['phone' => $user->phone, 'password' => self::PASSWORD];
        $this->postJson(self::LOGIN, $credentials)->assertOk()->assertJsonPath('code', 'CODE_REQUIRED');
        $this->postJson(self::LOGIN, $credentials + ['code' => '000000'])->assertUnprocessable();
        $this->assertDatabaseCount('panel_sessions', 0);
        $this->postJson(self::LOGIN, $credentials + ['code' => '042681'])->assertOk()
            ->assertJsonStructure(['data' => ['access_token']]);
        Http::assertNothingSent();
    }

    private function admin(string $phone, string $role = 'super-admin'): User
    {
        $user = User::create(['first_name' => 'Test', 'last_name' => 'Staff', 'phone' => $phone,
            'password' => Hash::make(self::PASSWORD), 'type' => 'admin', 'user_type' => 'Admin', 'is_active' => true]);
        $user->assignRole($role);
        return $user;
    }

    private function login(): string
    {
        $this->app->instance('env', 'local');
        config(['services.local_panel_password' => self::PASSWORD, 'services.sms_demo_code' => null]);
        Http::fake();
        $this->artisan('panel:admin', ['--local' => true])->assertSuccessful();
        $credentials = ['phone' => PanelMobile::LOCAL, 'password' => self::PASSWORD];
        $this->postJson('/api/fa/v1/auth/login', $credentials)->assertForbidden();
        $this->postJson(self::LOGIN, ['phone' => PanelMobile::LOCAL, 'password' => 'wrong'])->assertUnauthorized();
        $logger = \Mockery::mock(\Psr\Log\LoggerInterface::class);
        $logger->shouldReceive('info')->once()->andReturnUsing(function ($message, $context) use (&$code) {
            $code = $context['code'];
        });
        Log::shouldReceive('build')->once()->andReturn($logger);
        Log::shouldReceive('info')->andReturnNull();
        $this->postJson(self::LOGIN, $credentials)->assertOk()->assertJsonPath('code', 'CODE_REQUIRED')->assertJsonPath('data', null);
        $this->postJson(self::LOGIN, $credentials + ['code' => $code === '000000' ? '000001' : '000000'])->assertUnprocessable();
        $token = $this->postJson(self::LOGIN, $credentials + ['code' => $code])->assertOk()
            ->assertJsonPath('data.expires_in_minutes', 720)->json('data.access_token');
        $this->postJson(self::LOGIN, $credentials + ['code' => $code])->assertUnprocessable();
        Http::assertNothingSent();
        auth('api')->forgetUser();
        return $token;
    }

    public function test_password_alone_and_old_tokens_cannot_open_panel(): void
    {
        $user = $this->admin('09120000004');
        $this->postJson('/api/fa/v1/auth/login', ['phone' => $user->phone, 'password' => self::PASSWORD])->assertForbidden();
        $token = \Tymon\JWTAuth\Facades\JWTAuth::fromUser($user);
        $this->withToken($token)->getJson(self::ADMIN)->assertUnauthorized();
        $this->assertDatabaseCount('panel_sessions', 0);
    }

    public function test_local_login_and_inactivity(): void
    {
        $this->freezeTime();
        $token = $this->login();
        $this->withToken($token)->getJson(self::ADMIN)->assertOk();
        $this->travel(119)->minutes();
        $this->getJson('/api/fa/v1/website/menu-badges')->assertOk();
        $this->travel(1)->minutes();
        $this->getJson(self::ADMIN)->assertUnauthorized();
    }

    public function test_absolute_expiration_even_with_activity(): void
    {
        $this->freezeTime();
        $this->withToken($this->login());
        for ($i = 0; $i < 11; $i++) {
            $this->travel(1)->hour();
            $this->postJson('/api/fa/v1/auth/panel/activity')->assertNoContent();
        }
        $this->travel(1)->hour();
        $this->getJson(self::ADMIN)->assertUnauthorized();
    }

    public function test_local_account_is_refused_outside_development(): void
    {
        $token = $this->login();
        $this->app->instance('env', 'production');
        $this->artisan('panel:admin', ['--local' => true])->assertFailed();
        $this->postJson(self::LOGIN, ['phone' => PanelMobile::LOCAL, 'password' => self::PASSWORD])->assertUnauthorized();
        $this->withToken($token)->getJson(self::ADMIN)->assertUnauthorized();
    }

    public function test_view_only_cannot_edit_or_export_and_has_no_sensitive_access(): void
    {
        $user = $this->admin('09120000001', 'finance');
        $user->syncRoles([]);
        $user->givePermissionTo(['panel.products.view', 'panel.identity.view']);
        $this->actingAs($user, 'api');
        $url = '/api/v1/admin/catalog/products';
        $this->getJson($url)->assertOk();
        $this->putJson($url.'/1')->assertForbidden()->assertJsonPath('message', 'به این بخش دسترسی نداری');
        $this->getJson($url.'/export')->assertForbidden();
        $this->assertFalse($user->can('panel.iban.view'));
        $user->givePermissionTo('panel.products.export');
        $this->get($url.'/export')->assertDownload('products.csv');
        $this->putJson($url.'/1')->assertForbidden();
    }

    public function test_only_super_admin_can_create_or_reset_and_last_super_admin_is_protected(): void
    {
        $super = $this->admin('09120000001');
        $staff = $this->admin('09120000002', 'support');
        $staff->givePermissionTo(['access.admins.create', 'access.admins.update']);
        $data = ['first_name' => 'Test', 'last_name' => 'Staff', 'phone' => $staff->phone,
            'role_ids' => [Role::findByName('support', 'api')->id], 'password' => self::PASSWORD,
            'password_confirmation' => self::PASSWORD];
        $this->actingAs($staff, 'api')->postJson(self::ADMIN, $data)->assertForbidden();
        $this->putJson(self::ADMIN.'/'.$staff->id, $data)->assertForbidden();
        $this->actingAs($super, 'api')->putJson(self::ADMIN.'/'.$staff->id, $data)->assertOk();
        $this->assertSame('[redacted]', LogEntry::where('action', 'password.reset')->sole()->meta['changes'][0]['to']);
        $data['phone'] = $super->phone;
        $this->putJson(self::ADMIN.'/'.$super->id, $data)->assertUnprocessable();
        $this->assertTrue($super->fresh()->hasRole('super-admin'));
        $this->assertDatabaseCount('panel_sessions', 0);
    }

    public function test_user_search_and_matrix_are_restricted(): void
    {
        $admin = $this->admin('09120000001', 'finance');
        $url = '/api/fa/v1/website/panel/users?q=0912';
        $this->actingAs($admin, 'api')->getJson($url)->assertForbidden();
        $admin->givePermissionTo('panel.users.view');
        $this->getJson($url)->assertOk()->assertJsonCount(0, 'data');
        $this->assertCount(92, \Modules\Auth\Support\PanelPermissions::catalog());
        $this->assertFalse($admin->can('panel.identity.view'));
        $this->assertFalse($admin->can('panel.iban.view'));
    }

    public function test_server_command_uses_hidden_password_and_preserves_existing_roles(): void
    {
        $staff = $this->admin('09120000002', 'support');
        $this->artisan('panel:admin')->expectsQuestion('Mobile', '09120000003')
            ->expectsQuestion('Full name', 'مدیر کل')->expectsQuestion('Password', self::PASSWORD)
            ->expectsQuestion('Confirm password', self::PASSWORD)->assertSuccessful();
        $user = User::where('phone', '09120000003')->sole();
        $this->assertTrue($user->hasRole('super-admin'));
        $this->assertTrue(Hash::check(self::PASSWORD, $user->password));
        $this->assertStringNotContainsString(self::PASSWORD, json_encode(DB::table('logs')->get()));
        $this->seed(\Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder::class);
        $this->assertFalse($staff->fresh()->hasRole('super-admin'));
    }
}
