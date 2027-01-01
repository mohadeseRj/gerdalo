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

    public function test_demo_code_works_for_two_numbers_and_wrong_code_is_rejected_without_sms(): void
    {
        Http::preventStrayRequests();
        Http::fake();
        config(['services.sms_demo_code' => '042681', 'services.marketplace_sms' => 'kavenegar']);
        foreach ([self::PHONE, '09351234567'] as $phone) {
            $sent = $this->postJson(self::API.'send', ['phone' => $phone])
                ->assertOk()->assertHeader('X-Otp-Local', '1')->assertHeader('X-Otp-Length', '6')
                ->assertHeader('X-Otp-Demo-Code', '042681');
            $data = ['phone' => $phone, 'challenge' => $sent->headers->get('X-Otp-Challenge')];
            $this->postJson(self::API.'verify', $data + ['otp' => '123456'])
                ->assertUnprocessable()->assertJsonPath('code', 'OTP_INVALID')->assertJsonMissingPath('data.access_token');
            $this->postJson(self::API.'verify', $data + ['otp' => config('services.sms_demo_code')])
                ->assertOk()->assertJsonPath('data.user.type', 'customer')->assertJsonStructure(['data' => ['access_token']]);
            $this->app['auth']->forgetGuards();
        }
        $this->assertDatabaseCount('users', 2);
        Http::assertNothingSent();
    }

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
        $sent = $this->postJson(self::API.'send', ['phone' => '+۹۸ ۹۱۲ ۳۴۵ ۶۷۸۹'])
            ->assertOk()->assertJsonPath('data', null);
        $this->assertDatabaseCount('users', 0);
        $code = $this->sentCode();
        $wrongCode = $code === '000000' ? '000001' : '000000';
        $this->postJson(self::API.'verify', ['phone' => self::PHONE, 'otp' => $wrongCode])->assertUnprocessable();
        $this->assertDatabaseCount('users', 0);

        $verified = ['phone' => self::PHONE, 'otp' => $code, 'challenge' => $sent->headers->get('X-Otp-Challenge')];
        $session = $this->postJson(self::API.'verify', $verified + ['type' => 'admin', 'first_name' => 'Injected'])
            ->assertOk()->assertJsonPath('data.user.type', 'customer')->assertJsonPath('data.user.can_sell', false)
            ->assertJsonPath('data.expires_in_minutes', 43200);
        $payload = \Tymon\JWTAuth\Facades\JWTAuth::setToken($session->json('data.access_token'))->getPayload();
        $this->assertSame(30 * 86400, $payload['exp'] - $payload['iat']);
        $user = User::query()->sole();
        $this->assertSame('', $user->first_name);
        $this->assertSame('', $user->last_name);
        $this->assertNull($user->email);
        $this->postJson('/api/en/v1/auth/otp/verify', $verified)
            ->assertUnprocessable()->assertJsonPath('code', 'OTP_EXPIRED')->assertJsonMissingPath('data.access_token');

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

    public function test_error_limit_invalidates_code_across_ips(): void
    {
        $this->fakeSms();
        $this->postJson(self::API.'send', ['phone' => self::PHONE])->assertOk();
        $code = $this->sentCode();
        $wrong = $code === '000000' ? '000001' : '000000';
        for ($i = 1; $i <= 5; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => "192.0.2.$i"])
                ->postJson(self::API.'verify', ['phone' => self::PHONE, 'otp' => $wrong])
                ->assertStatus($i === 5 ? 429 : 422);
        }
        $this->postJson(self::API.'verify', ['phone' => self::PHONE, 'otp' => $code])
            ->assertUnprocessable()->assertJsonPath('code', 'OTP_EXPIRED');
    }

    public function test_ip_limit_applies_across_numbers_and_languages(): void
    {
        $this->fakeSms();
        for ($i = 0; $i < 10; $i++) {
            $this->postJson(self::API.'send', ['phone' => "0912345678$i"])->assertOk();
        }
        $this->postJson('/api/en/v1/auth/otp/send', ['phone' => '09123456800'])
            ->assertTooManyRequests()->assertHeader('Retry-After');
        Http::assertSentCount(10);
    }

    public function test_local_delivery_and_edit_cancel_only_the_matching_challenge(): void
    {
        config(['services.marketplace_sms' => 'local']);
        $phone = ['phone' => self::PHONE];
        $response = $this->postJson(self::API.'send', $phone)->assertOk()->assertHeader('X-Otp-Local', '1');
        $code = cache('local-sms:'.hash('sha256', self::PHONE));
        $this->assertMatchesRegularExpression('/^[0-9]{6}$/', $code);
        $this->postJson(self::API.'cancel', $phone + ['challenge' => $response->headers->get('X-Otp-Challenge')])->assertOk();
        $this->postJson(self::API.'verify', $phone + ['otp' => $code])->assertUnprocessable();
    }

    public function test_inactive_account_is_disclosed_only_after_verification(): void
    {
        $this->fakeSms();
        User::create(['first_name' => 'Test', 'last_name' => 'Buyer', 'phone' => self::PHONE,
            'type' => User::TYPE_CUSTOMER, 'password' => bcrypt('fixture'), 'is_active' => false]);
        $this->postJson(self::API.'send', ['phone' => self::PHONE])->assertOk();
        $this->postJson(self::API.'verify', ['phone' => self::PHONE, 'otp' => $this->sentCode()])
            ->assertForbidden()->assertJsonPath('code', 'OTP_ACCOUNT_UNAVAILABLE')->assertJsonMissingPath('data.access_token');
    }

    public function test_settings_control_new_challenges_and_message_fallback(): void
    {
        $this->fakeSms();
        $settings = [
            'otp_length' => 4, 'otp_lifetime' => 15, 'otp_resend' => 5, 'otp_attempts' => 2,
            'otp_messages_fa' => ['expired' => 'Expired fixture', 'blocked' => 'Default fixture'],
            'otp_messages_en' => ['expired' => 'English fixture'],
        ];
        \Illuminate\Support\Facades\DB::table('marketplace_settings')->where('id', 1)
            ->update(['values' => json_encode($settings)]);
        $this->getJson('/api/en/v1/auth/otp/messages')->assertOk()
            ->assertJsonPath('data.expired', 'English fixture')->assertJsonPath('data.blocked', 'Default fixture');
        $phone = ['phone' => self::PHONE];
        $first = $this->postJson(self::API.'send', $phone)->assertOk()
            ->assertHeader('X-Otp-Length', '4')->assertHeader('Retry-After', '5');
        $code = $this->sentCode();
        $this->assertSame(4, strlen($code));
        $this->travel(6)->seconds();
        $this->postJson(self::API.'send', $phone)->assertOk();
        $this->postJson(self::API.'verify', $phone + ['otp' => $code, 'challenge' => $first->headers->get('X-Otp-Challenge')])
            ->assertUnprocessable()->assertJsonPath('code', 'OTP_EXPIRED');
        $code = $this->sentCode();
        $this->travel(16)->seconds();
        $this->postJson(self::API.'verify', $phone + ['otp' => $code])->assertUnprocessable();
    }

    public function test_local_adapter_refuses_delivery_in_production(): void
    {
        $this->app->detectEnvironment(fn () => 'production');
        config(['services.marketplace_sms' => 'local']);
        $this->postJson(self::API.'send', ['phone' => self::PHONE])->assertServiceUnavailable();
        $this->assertNull(cache('local-sms:'.hash('sha256', self::PHONE)));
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
