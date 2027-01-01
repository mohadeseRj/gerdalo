<?php

namespace Modules\Auth\Http\Controllers\Api\V1;

use App\Services\MarketplaceSettings;
use App\Traits\ApiResponse;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;
use Modules\Auth\Repositories\AuthRepo;
use Modules\Auth\Support\KavenegarSms;
use Modules\Auth\Support\LocalSms;
use Modules\Auth\Support\PanelMobile;
use Modules\Users\Support\MarketplaceIdentity;

final class MarketplaceOtpController
{
    use ApiResponse;

    public function messages(): JsonResponse
    {
        $settings = MarketplaceSettings::read()['values'];
        $language = app()->getLocale();

        return $this->successResponse(array_filter($settings["otp_messages_$language"] ?? [])
            + array_filter($settings['otp_messages_fa']));
    }

    public function send(Request $request): JsonResponse
    {
        $phone = $this->phone($request);
        if ($phone === PanelMobile::LOCAL) {
            return $this->deliveryUnavailable();
        }

        return $this->withChallengeLock($phone, function (string $key) use ($phone) {
            $settings = MarketplaceSettings::read()['values'];
            $limitKey = "$key:send";
            if (RateLimiter::tooManyAttempts($limitKey, 1)) {
                return $this->tooManyAttempts()->header('Retry-After', RateLimiter::availableIn($limitKey));
            }

            RateLimiter::hit($limitKey, $settings['otp_resend']);
            $demo = config('services.sms_demo_code');
            $local = $demo !== null && $demo !== '';
            if ($local) {
                $code = $demo;
                $length = strlen($code);
            } else {
                $length = $settings['otp_length'];
                $code = str_pad((string) random_int(0, 10 ** $length - 1), $length, '0', STR_PAD_LEFT);
                $sms = config('services.marketplace_sms') === 'local' ? new LocalSms() : new KavenegarSms();
                $sent = $sms->deliver($phone, $code);
                \Modules\Users\Notifications\NoticeDelivery::recordSmsResult($sent);
                if (!$sent) {
                    return $this->deliveryUnavailable();
                }
                $local = $sms instanceof LocalSms;
            }

            $id = bin2hex(random_bytes(16));
            Cache::put($key, [
                'digest' => $this->digest($phone, $code),
                'id' => $id,
                'length' => $length,
                'lifetime' => $settings['otp_lifetime'],
                'attempts' => $settings['otp_attempts'],
            ], $settings['otp_lifetime']);
            RateLimiter::clear("$key:verify");

            $response = $this->successResponse(null, $local ? 'OTP_LOCAL' : 'OTP_SENT',
                $local ? 'Test code stored locally.' : 'Verification code sent.')
                ->header('X-Otp-Challenge', $id)
                ->header('X-Otp-Length', $length)
                ->header('X-Otp-Local', $local ? '1' : '0')
                ->header('Retry-After', $settings['otp_resend']);

            return $demo ? $response->header('X-Otp-Demo-Code', $demo) : $response;
        });
    }

    public function cancel(Request $request): JsonResponse
    {
        $phone = $this->phone($request);
        $id = $request->validate(['challenge' => 'required|string|size:32'])['challenge'];

        return $this->withChallengeLock($phone, function (string $key) use ($id) {
            $challenge = Cache::get($key);
            if (is_array($challenge) && $challenge['id'] === $id) {
                Cache::forget($key);
            }

            return $this->successResponse();
        });
    }

    public function verify(Request $request, AuthRepo $repo): JsonResponse
    {
        $phone = $this->phone($request);
        $request->merge(['otp' => MarketplaceIdentity::normalizeDigits($request->input('otp'))]);
        $code = $request->validate(['otp' => ['required', 'string', 'regex:/\A[0-9]{4,10}\z/']])['otp'];

        return $this->withChallengeLock($phone, function (string $key) use ($phone, $code, $request, $repo) {
            $challenge = Cache::get($key);
            if (!is_array($challenge) || ($request->has('challenge') && $request->input('challenge') !== $challenge['id'])) {
                return $this->errorResponse('OTP_EXPIRED', 'The code has expired.', 422);
            }

            $limitKey = "$key:verify";
            if (strlen($code) !== $challenge['length'] || !hash_equals($challenge['digest'], $this->digest($phone, $code))) {
                $attempts = RateLimiter::hit($limitKey, $challenge['lifetime']);
                if ($attempts >= $challenge['attempts']) {
                    Cache::forget($key);
                    return $this->tooManyAttempts();
                }

                return $this->errorResponse('OTP_INVALID', 'The code is incorrect.', 422);
            }

            Cache::forget($key);
            RateLimiter::clear($limitKey);

            return $repo->loginWithVerifiedMobile($request, $phone);
        });
    }

    private function phone(Request $request): string
    {
        $phone = $request->input('phone');
        if (is_string($phone)) {
            $request->merge(['phone' => str_replace('-', '', \App\Support\InputText::number($phone))]);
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
