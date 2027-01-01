<?php

namespace Modules\Users\Services\Money;

use App\Exceptions\CodedError;
use App\Services\MarketplaceSettings;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;
use Modules\Auth\Support\KavenegarSms;
use Modules\Auth\Support\LocalSms;
use Modules\Users\Models\User;

/** The SMS code that confirms a change of the bank account, with the limits of the login code (D-10). */
final class PhoneCode
{
    /** @return array{length: int, resend: int, local: bool, demo_code?: string} */
    public function send(User $user, ?string $mobile = null): array
    {
        $key = $mobile ? "mobile-code:$user->id" : "bank-code:$user->id";
        $user = clone $user;
        $user->phone = $mobile ?? $user->phone;
        if (!$user->phone) throw new CodedError('no_phone', 422);
        $settings = MarketplaceSettings::read()['values'];
        return Cache::lock("$key:lock", 30)->block(5, function () use ($user, $settings, $key) {
            if (RateLimiter::tooManyAttempts("$key:send", 1)) throw new CodedError('code_wait', 429);
            RateLimiter::hit("$key:send", $settings['otp_resend']);
            $demo = config('services.sms_demo_code');
            $local = $demo !== null && $demo !== '';
            if ($local) {
                $code = (string) $demo;
            } else {
                $code = str_pad((string) random_int(0, 10 ** $settings['otp_length'] - 1), $settings['otp_length'], '0', STR_PAD_LEFT);
                $sms = config('services.marketplace_sms') === 'local' ? new LocalSms() : new KavenegarSms();
                if (!$sms->deliver($user->phone, $code)) throw new CodedError('code_unavailable', 503);
                $local = $sms instanceof LocalSms;
            }
            Cache::put($key, ['digest' => $this->digest($user, $code), 'attempts' => 0], $settings['otp_lifetime']);
            RateLimiter::clear("$key:verify");

            return ['length' => strlen($code), 'resend' => (int) $settings['otp_resend'], 'local' => $local]
                + ($demo ? ['demo_code' => (string) $demo] : []);
        });
    }

    /** A code works once. */
    public function confirm(User $user, string $code, ?string $mobile = null): void
    {
        $user = clone $user;
        $user->phone = $mobile ?? $user->phone;
        $settings = MarketplaceSettings::read()['values'];
        $key = $mobile ? "mobile-code:$user->id" : "bank-code:$user->id";
        Cache::lock("$key:lock", 30)->block(5, function () use ($user, $code, $settings, $key) {
            $found = Cache::get($key);
            if (!is_array($found)) throw new CodedError('code_expired', 422);
            if (!hash_equals($found['digest'], $this->digest($user, $code))) {
                if (RateLimiter::hit("$key:verify", $settings['otp_lifetime']) >= $settings['otp_attempts']) Cache::forget($key);
                throw new CodedError('code_invalid', 422);
            }
            Cache::forget($key);
        });
    }

    private function digest(User $user, string $code): string
    {
        return hash_hmac('sha256', "bank:$user->id:$user->phone:$code", config('app.key'));
    }
}
