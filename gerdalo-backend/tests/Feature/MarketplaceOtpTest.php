<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Modules\Users\Models\User;
use Tests\TestCase;

final class MarketplaceOtpTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/fa/v1/auth/otp/';
    private const PHONE = '09123456789';

    private function fakeSms(int $status = 200): void
    {
        config([
            'services.kavenegar.key' => 'test-key',
            'services.kavenegar.login_template' => 'test-template',
        ]);
        Http::preventStrayRequests();
        Http::fake([
            'https://api.kavenegar.com/*' => Http::response([
                'return' => ['status' => $status],
                'entries' => [['messageid' => 123]],
            ]),
        ]);
    }

    private function sentCode(): string
    {
        /** @var Request $request */
        [$request] = Http::recorded()->last();
        $this->assertSame(self::PHONE, $request['receptor']);
        $this->assertSame('test-template', $request['template']);

        return $request['token'];
    }

    public function test_verified_new_mobile_opens_a_profile_and_reuses_the_same_account(): void
    {
        $this->fakeSms();
        $this->postJson(self::API.'send', ['phone' => '+۹۸ ۹۱۲ ۳۴۵ ۶۷۸۹'])
            ->assertOk()->assertJsonPath('data', null);
        $this->assertDatabaseCount('users', 0);
        $code = $this->sentCode();
        $wrongCode = $code === '000000' ? '000001' : '000000';
        $this->postJson(self::API.'verify', ['phone' => self::PHONE, 'otp' => $wrongCode])->assertUnprocessable();
        $this->assertDatabaseCount('users', 0);

        $verified = ['phone' => self::PHONE, 'otp' => $code];
        $session = $this->postJson(self::API.'verify', $verified + ['type' => 'admin', 'first_name' => 'Injected'])
            ->assertOk()->assertJsonPath('data.user.type', 'customer')->assertJsonPath('data.user.can_sell', false);
        $user = User::query()->sole();
        $this->assertSame('', $user->first_name);
        $this->assertSame('', $user->last_name);
        $this->assertNull($user->email);
        $this->postJson(self::API.'verify', $verified)->assertUnprocessable();

        $this->app['auth']->forgetGuards();
        $this->withToken($session->json('data.access_token'))
            ->putJson('/api/fa/v1/account/profile', ['first_name' => 'Buyer', 'last_name' => 'Fixture'])
            ->assertOk()->assertJsonPath('data.first_name', 'Buyer');
        $this->flushHeaders();
        $this->travel(61)->seconds();
        $this->postJson(self::API.'send', ['phone' => self::PHONE])->assertOk();
        $this->postJson(self::API.'verify', ['phone' => self::PHONE, 'otp' => $this->sentCode()])
            ->assertOk()->assertJsonPath('data.user.id', $user->id);
        $this->assertDatabaseCount('users', 1);
    }

    public function test_code_expires_and_resend_is_throttled_across_locales_and_phone_formats(): void
    {
        $this->fakeSms();
        $this->postJson(self::API.'send', ['phone' => self::PHONE])->assertOk();
        $this->postJson('/api/en/v1/auth/otp/send', ['phone' => '+989123456789'])->assertTooManyRequests();
        $code = $this->sentCode();
        $this->travel(301)->seconds();
        $this->postJson(self::API.'verify', ['phone' => self::PHONE, 'otp' => $code])->assertUnprocessable();
        $this->assertDatabaseCount('users', 0);
    }

    public function test_sms_rejection_does_not_create_a_challenge(): void
    {
        $this->fakeSms(404);
        $this->postJson(self::API.'send', ['phone' => self::PHONE])->assertServiceUnavailable();
        $this->postJson(self::API.'verify', ['phone' => self::PHONE, 'otp' => $this->sentCode()])
            ->assertUnprocessable();
        $this->assertDatabaseCount('users', 0);
    }

    public function test_marketplace_otp_cannot_sign_in_an_admin(): void
    {
        $this->fakeSms();
        User::query()->create([
            'first_name' => 'Admin',
            'last_name' => 'Fixture',
            'phone' => '+989123456789',
            'type' => User::TYPE_ADMIN,
            'password' => 'test-password',
        ]);
        $this->postJson(self::API.'send', ['phone' => self::PHONE])->assertOk();
        $this->postJson(self::API.'verify', ['phone' => self::PHONE, 'otp' => $this->sentCode()])->assertForbidden();
        $this->assertDatabaseCount('users', 1);
    }
}
