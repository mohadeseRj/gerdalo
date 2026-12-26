<?php

namespace Modules\Auth\Http\Controllers\Api\V1;

use App\Traits\ApiResponse;
use Closure;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;
use Modules\Auth\Repositories\AuthRepo;
use Modules\Users\Support\MarketplaceIdentity;

final class MarketplaceOtpController
{
    use ApiResponse;

    private const LIFETIME = 300;

    public function send(Request $request): JsonResponse
    {
        $phone = $this->phone($request);
        if ($phone === \Modules\Auth\Support\PanelMobile::LOCAL) {
            return $this->deliveryUnavailable();
        }

        return $this->withChallengeLock($phone, function (string $key) use ($phone) {
            $limitKey = "$key:send";
            if (RateLimiter::tooManyAttempts($limitKey, 1)) {
                return $this->tooManyAttempts();
            }

            RateLimiter::hit($limitKey, 60);
            $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

            if (!self::deliver($phone, $code)) {
                return $this->deliveryUnavailable();
            }

            Cache::put($key, $this->digest($phone, $code), self::LIFETIME);

            return $this->successResponse(null, 'OTP_SENT', 'Verification code sent.');
        });
    }

    public static function deliver(string $phone, string $code): bool
    {
        $apiKey = config('services.kavenegar.key');
        $template = config('services.kavenegar.login_template');
        if (blank($apiKey) || blank($template)) {
            return false;
        }

        try {
            $response = Http::acceptJson()->withoutRedirecting()->timeout(8)
                ->get("https://api.kavenegar.com/v1/{$apiKey}/verify/lookup.json", [
                    'receptor' => $phone,
                    'token' => $code,
                    'template' => $template,
                    'type' => 'sms',
                ]);
        } catch (ConnectionException) {
            return false;
        }

        if (! $response->successful() || (int) $response->json('return.status') !== 200
            || ! $response->json('entries.0.messageid')) {
            return false;
        }

        return true;
    }

    public function verify(Request $request, AuthRepo $repo): JsonResponse
    {
        $phone = $this->phone($request);
        $request->merge(['otp' => MarketplaceIdentity::normalizeDigits($request->input('otp'))]);
        $code = $request->validate(['otp' => ['required', 'string', 'regex:/\A[0-9]{6}\z/']])['otp'];

        return $this->withChallengeLock($phone, function (string $key) use ($phone, $code, $request, $repo) {
            $limitKey = "$key:verify";
            if (RateLimiter::tooManyAttempts($limitKey, 5)) {
                return $this->tooManyAttempts();
            }

            $expected = Cache::get($key);
            if (! is_string($expected) || ! hash_equals($expected, $this->digest($phone, $code))) {
                RateLimiter::hit($limitKey, self::LIFETIME);

                return $this->errorResponse('OTP_INVALID', 'The code is incorrect or has expired.', 422);
            }

            $response = $repo->loginWithVerifiedMobile($request, $phone);
            Cache::forget($key);
            RateLimiter::clear($limitKey);

            return $response;
        });
    }

    private function phone(Request $request): string
    {
        $phone = $request->input('phone');
        if (is_string($phone)) {
            $request->merge(['phone' => str_replace(['(', ')', '-'], '', \App\Support\InputText::number($phone))]);
        }

        $phone = $request->validate([
            'phone' => ['required', 'string', 'regex:/\A(?:\+98|0098|98|0)?9[0-9]{9}\z/'],
        ])['phone'];

        return '0'.substr($phone, -10);
    }

    private function digest(string $phone, string $code): string
    {
        return hash_hmac('sha256', "$phone:$code", config('app.key'));
    }

    private function withChallengeLock(string $phone, Closure $callback): JsonResponse
    {
        $key = 'marketplace-otp:'.$this->digest($phone, '');
        $lock = Cache::lock("$key:lock", 30);
        if (! $lock->get()) {
            return $this->tooManyAttempts();
        }

        try {
            return $callback($key);
        } finally {
            $lock->release();
        }
    }

    private function tooManyAttempts(): JsonResponse
    {
        return $this->errorResponse('OTP_THROTTLED', 'Too many attempts. Please try again later.', 429);
    }

    private function deliveryUnavailable(): JsonResponse
    {
        return $this->errorResponse('OTP_UNAVAILABLE', 'SMS delivery is currently unavailable.', 503);
    }
}
