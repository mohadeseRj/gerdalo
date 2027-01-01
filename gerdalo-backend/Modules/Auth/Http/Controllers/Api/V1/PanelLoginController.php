<?php

namespace Modules\Auth\Http\Controllers\Api\V1;

use App\Support\InputText;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Modules\Auth\Repositories\AuthRepo;
use Modules\Auth\Support\KavenegarSms;
use Modules\Auth\Support\PanelMobile;
use Modules\Users\Models\User;

final class PanelLoginController
{
    use ApiResponse;

    public function __invoke(Request $request, AuthRepo $repo): JsonResponse
    {
        $phone = PanelMobile::normalize($request->input('phone'));
        $request->merge(['phone' => $phone, 'code' => InputText::normalizeDigits($request->input('code'))]);
        $data = $request->validate([
            'phone' => 'required|string', 'password' => 'required|string|max:72',
            'code' => 'nullable|string|regex:/\A[0-9]{6}\z/',
        ]);
        $key = 'panel:'.hash_hmac('sha256', $phone, config('app.key'));
        $lock = Cache::lock($key.':lock', 30);
        if (!$lock->get()) {
            return $this->errorResponse('BUSY', 'دوباره تلاش کنید.', 429);
        }
        try {
            $limit = $key.':attempts';
            if (RateLimiter::tooManyAttempts($limit, 5)) {
                return $this->errorResponse('LIMIT', 'تعداد تلاش‌ها بیش از حد مجاز است.', 429);
            }
            $users = PanelMobile::matches($phone)->limit(2)->get();
            $user = $users->first();
            if ($users->count() !== 1 || !$user->isAdmin() || $user->trashed() || !$user->is_active
                || !PanelMobile::allowed($user) || !Hash::check($data['password'], $user->password)
                || ($phone === PanelMobile::LOCAL && !hash_equals(config('services.local_panel_password'), $data['password']))) {
                RateLimiter::hit($limit, 300);
                return $this->errorResponse('INVALID_CREDENTIALS', 'موبایل یا رمز عبور درست نیست.', 401);
            }
            if (!app()->environment('local') || !filled(config('services.sms_demo_code'))) {
                if (!isset($data['code'])) {
                    return $this->send($user, $key);
                }

                $expected = Cache::get($key);
                if (!is_string($expected) || !hash_equals($expected, $this->digest($user, $data['code']))) {
                    RateLimiter::hit($limit, 300);
                    return $this->errorResponse('OTP_INVALID', 'کد ورود اشتباه است یا مهلت آن تمام شده است.', 422);
                }
            }
            Cache::forget($key);
            RateLimiter::clear($limit);

            return DB::transaction(function () use ($user, $request, $repo) {
                $current = User::admins()->lockForUpdate()->findOrFail($user->id);
                abort_unless($current->is_active && $current->password === $user->password && $current->phone === $user->phone, 401);
                return $repo->completeLogin($current, $request, 'panel');
            });
        } finally {
            $lock->release();
        }
    }

    private function send(User $user, string $key): JsonResponse
    {
        $phone = PanelMobile::normalize($user->phone);
        if (RateLimiter::tooManyAttempts($key.':send', 1)) {
            return $this->errorResponse('LIMIT', 'برای دریافت کد تازه یک دقیقه صبر کنید.', 429);
        }
        RateLimiter::hit($key.':send', 60);
        $demo = config('services.sms_demo_code'); // SMS_DEMO_MODE: fixed code, nothing is sent
        $code = filled($demo) ? (string) $demo : str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        if ($phone === PanelMobile::LOCAL) {
            Log::build(['driver' => 'single', 'path' => storage_path('logs/panel-local.log')])
                ->info('Panel login code', ['code' => $code]);
        } elseif (!filled($demo) && (app()->environment('local', 'testing') || !(new KavenegarSms)->deliver($phone, $code))) {
            return $this->errorResponse('OTP_UNAVAILABLE', 'ارسال کد ورود در دسترس نیست.', 503);
        }
        Cache::put($key, $this->digest($user, $code), 300);
        return $this->successResponse(null, 'CODE_REQUIRED', 'کد ورود را وارد کنید.');
    }

    private function digest(User $user, string $code): string
    {
        return hash_hmac('sha256', "$user->id:$user->phone:$user->password:$code", config('app.key'));
    }
}
