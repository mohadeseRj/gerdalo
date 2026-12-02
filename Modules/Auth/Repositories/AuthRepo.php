<?php

namespace Modules\Auth\Repositories;

use App\Traits\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Modules\Auth\Models\EmailVerificationToken;
use Modules\Auth\Notifications\FailedLoginAttemptNotification;
use Modules\Auth\Notifications\PasswordChangeCodeNotification;
use Modules\Auth\Notifications\PasswordResetSuccessNotification;
use Modules\Log\Services\LogService;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Models\User;

class AuthRepo
{
    use ApiResponse;

    public function __construct(
        protected LogService $logService
    ) {}
    /**
     * Maximum failed login attempts before notification
     */
    private const MAX_FAILED_ATTEMPTS = 3;

    /**
     * Maximum failed login attempts before account lockout
     */
    private const MAX_FAILED_ATTEMPTS_LOCKOUT = 10;

    /**
     * Account lockout duration in minutes
     */
    private const LOCKOUT_DURATION_MINUTES = 15;

    /**
     * Rate limit attempts
     */
    private const RATE_LIMIT_ATTEMPTS = 5;

    /**
     * Rate limit decay in seconds
     */
    private const RATE_LIMIT_DECAY = 60;

    /**
     * Handle user login
     */
    public function login(Request $request): JsonResponse
    {
        $email = $request->input('email');
        $phone = $request->input('phone');
        $password = $request->input('password');
        $identifier = $phone ?: $email;

        $key = "login:{$identifier}:" . $request->ip();

        if (RateLimiter::tooManyAttempts($key, self::RATE_LIMIT_ATTEMPTS)) {
            return $this->errorResponse('TOO_MANY_ATTEMPTS', 'Too many attempts. Please try again later.', 429);
        }

        $query = User::query()
            ->where('type', '!=', User::TYPE_DESIGNER)
            ->select([
                'id',
                'email',
                'phone',
                'password',
                'first_name',
                'last_name',
                'about',
                'type',
                'role_ids',
                'is_active',
                'email_verified_at',
                'failed_login_attempts',
                'last_failed_login_at',
                'failed_login_notified',
                'avatar_id',
            ])
            ->with(['avatar:id,path,disk']);

        if ($phone) {
            $query->where('phone', $phone);
        } else {
            $query->where('email', $email);
        }

        $user = $query->first();

        if (! $user) {
            RateLimiter::hit($key, self::RATE_LIMIT_DECAY);
            $this->logService->log([
                'type' => 'auth',
                'category' => 'auth',
                'action' => 'login.failed',
                'description' => 'Failed login attempt (user not found)',
                'actor_id' => null,
                'request_method' => 'POST',
                'request_path' => $request->path() ? '/' . ltrim($request->path(), '/') : '/api/v1/auth/login',
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'status' => 'failure',
                'http_status' => 401,
                'meta' => ['reason' => 'user_not_found', 'identifier' => $identifier],
            ]);
            return $this->errorResponse("INVALID_CREDENTIALS", 'Invalid credentials.', 401);
        }

        if ($this->isAccountLocked($user)) {
            $remainingMinutes = $this->getRemainingLockoutMinutes($user);

            Log::warning('Login attempt on locked account', [
                'identifier' => $identifier,
                'ip' => $request->ip(),
            ]);
            $this->logService->log([
                'type' => 'auth',
                'category' => 'auth',
                'action' => 'login.failed',
                'description' => 'Login attempt on locked account',
                'actor_id' => null,
                'subject_type' => 'user',
                'subject_id' => $user->id,
                'request_method' => 'POST',
                'request_path' => $request->path() ? '/' . ltrim($request->path(), '/') : '/api/v1/auth/login',
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'status' => 'failure',
                'http_status' => 423,
                'meta' => ['reason' => 'account_locked', 'identifier' => $identifier],
            ]);

            return $this->errorResponse(
                "ACCOUNT_LOCKED",
                "Account is temporarily locked due to too many failed attempts. Please try again in {$remainingMinutes} minutes.",
                423
            );
        }

        if (! Hash::check((string) $password, (string) $user->password)) {
            $this->handleFailedLogin($user, $request);
            RateLimiter::hit($key, self::RATE_LIMIT_DECAY);

            Log::warning('Failed login attempt', [
                'identifier' => $identifier,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);
            $this->logService->log([
                'type' => 'auth',
                'category' => 'auth',
                'action' => 'login.failed',
                'description' => 'Failed login attempt (invalid credentials)',
                'actor_id' => null,
                'subject_type' => 'user',
                'subject_id' => $user->id,
                'request_method' => 'POST',
                'request_path' => $request->path() ? '/' . ltrim($request->path(), '/') : '/api/v1/auth/login',
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'status' => 'failure',
                'http_status' => 401,
                'meta' => ['reason' => 'invalid_credentials', 'identifier' => $identifier],
            ]);

            $user->refresh();
            return $this->errorResponse('INVALID_CREDENTIALS', 'Invalid credentials.', 401, [
                'last_failed_login_at' => $user->last_failed_login_at?->toIso8601String(),
                'failed_login_attempts' => $user->failed_login_attempts,
            ]);
        }

        if (! $user->is_active) {
            return $this->errorResponse(
                'LOGIN_DISABLED',
                'Your account is pending approval. Please wait for an administrator to activate your account.',
                403
            );
        }

        // Email verification only for email-based admin accounts
        if ($user->email && ! $user->hasVerifiedEmail() && $user->type === User::TYPE_ADMIN) {
            return $this->errorResponse("EMAIL_NOT_VERIFIED", 'Please verify your email first.', 403);
        }

        RateLimiter::clear($key);

        return $this->completeLogin($user, $request, $identifier);
    }

    public function designerLogin(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:190'],
            'password' => ['required', 'string', 'max:255'],
        ]);
        $email = Str::lower($validated['email']);
        $user = User::query()->designers()->where('email', $email)->first();
        $passwordHash = $user?->password ?? '$2y$12$PWKn5JfnRaF1kDVpI8XtdOQXiS9cIn1uTUU9Q2.VYIlOfIrAm49da';

        if (! Hash::check($validated['password'], $passwordHash) || ! $user) {
            return $this->errorResponse('INVALID_CREDENTIALS', 'Invalid credentials.', 401);
        }

        if (! DesignerAccess::allowsPanel($user)) {
            return $this->successResponse([
                'status' => $user->designer_status ?? DesignerAccess::PENDING,
                'email_verified' => $user->hasVerifiedEmail(),
                'reason' => $user->designer_status === DesignerAccess::REJECTED
                    ? $user->designer_rejection_reason : null,
            ], 'DESIGNER_ACCOUNT_STATUS', 'Designer account status.');
        }

        return $this->completeLogin($user, $request, $email);
    }

    private function completeLogin(User $user, Request $request, string $identifier): JsonResponse
    {
        $token = Auth::guard('api')->login($user);
        $this->resetFailedLoginAttempts($user);
        $user->update(['last_login_at' => now()]);

        Log::info('User logged in successfully', [
            'user_id' => $user->id,
            'identifier' => $identifier,
            'ip' => $request->ip(),
        ]);
        $this->logService->log([
            'type' => 'auth',
            'category' => 'auth',
            'action' => 'login.success',
            'description' => match ($user->type) {
                'admin' => 'Admin logged in',
                'designer' => 'Designer logged in',
                default => 'Customer logged in',
            },
            'actor_id' => $user->id,
            'actor_type' => 'user',
            'user_type' => $user->type,
            'subject_type' => 'user',
            'subject_id' => $user->id,
            'request_method' => 'POST',
            'request_path' => $request->path() ? '/' . ltrim($request->path(), '/') : '/api/v1/auth/login',
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'status' => 'success',
            'http_status' => 200,
        ]);

        return $this->successResponse(
            [
                'access_token' => $token,
                'token_type' => 'bearer',
                'expires_in_minutes' => (int) config('jwt.ttl'),
                'user' => $this->userData($user),
            ],
            'LOGIN_SUCCESS',
            'Login successful.'
        );
    }

    /**
     * Get authenticated user
     */
    public function me(): JsonResponse
    {
        /** @var User $user */
        $user = Auth::guard('api')->user();

        if (! $user) {
            return $this->errorResponse("UNAUTHENTICATED", 'Unauthenticated.', 401);
        }

        if (! $user->is_active) {
            try {
                Auth::guard('api')->logout();
            } catch (\Tymon\JWTAuth\Exceptions\JWTException $e) {
                // Ignore invalidate failures (e.g. request carried an already-expired Bearer).
            }

            return $this->errorResponse(
                'LOGIN_DISABLED',
                'Your account is pending approval. Please wait for an administrator to activate your account.',
                403
            );
        }

        $user->load(['avatar:id,path,disk']);

        return $this->successResponse($this->userData($user), 'USER_DATA_RETRIEVED', 'User data retrieved successfully.');
    }

    /**
     * Handle user logout
     */
    public function logout(Request $request): JsonResponse
    {
        $user = null;

        try {
            $user = Auth::guard('api')->user();
            Auth::guard('api')->logout();
        } catch (\Tymon\JWTAuth\Exceptions\JWTException $e) {
            // Token already expired/invalid — treat as logged out.
        }

        if ($user) {
            Log::info('User logged out', [
                'user_id' => $user->id,
                'email' => $user->email,
                'ip' => $request->ip(),
            ]);
            $this->logService->log([
                'type' => 'auth',
                'category' => 'auth',
                'action' => 'logout',
                'description' => match ($user->type) {
                'admin' => 'Admin logged out',
                'designer' => 'Designer logged out',
                default => 'Customer logged out',
            },
                'actor_id' => $user->id,
                'actor_type' => 'user',
                'user_type' => $user->type,
                'subject_type' => 'user',
                'subject_id' => $user->id,
                'request_method' => 'POST',
                'request_path' => $request->path() ? '/' . ltrim($request->path(), '/') : null,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);
        }

        return $this->successResponse(null, 'LOGOUT_SUCCESS', 'Logged out successfully.');
    }

    /**
     * Handle user registration
     */
    public function register(Request $request): JsonResponse
    {
        $key = 'register:' . $request->ip();

        if (RateLimiter::tooManyAttempts($key, self::RATE_LIMIT_ATTEMPTS)) {
            return $this->errorResponse('TOO_MANY_ATTEMPTS', 'Too many attempts. Please try again later.', 429);
        }

        RateLimiter::hit($key, self::RATE_LIMIT_DECAY);

        $type = User::TYPE_CUSTOMER;

        $user = User::query()->create([
            'first_name' => $request->input('first_name'),
            'last_name' => $request->input('last_name'),
            'phone' => $request->input('phone'),
            'email' => null,
            'password' => Hash::make((string) $request->input('password')),
            'type' => $type,
            'user_type' => User::USER_TYPE_INFO,
            'is_active' => true,
            'email_verified_at' => now(),
        ]);

        Log::info('New user registered', [
            'user_id' => $user->id,
            'phone' => $user->phone,
            'type' => $user->type,
            'ip' => $request->ip(),
        ]);
        $this->logService->log([
            'type' => 'auth',
            'category' => 'auth',
            'action' => 'register',
            'description' => 'New user registered',
            'actor_id' => null,
            'subject_type' => 'user',
            'subject_id' => $user->id,
            'request_method' => 'POST',
            'request_path' => $request->path() ? '/' . ltrim($request->path(), '/') : null,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'status' => 'success',
            'http_status' => 201,
            'meta' => ['phone' => $user->phone, 'type' => $user->type],
        ]);

        return $this->successResponse(
            [
                'id' => $user->id,
                'phone' => $user->phone,
                'email' => $user->email,
                'full_name' => $user->first_name . ' ' . $user->last_name,
                'type' => $user->type,
                'email_verified' => true,
                'is_active' => true,
            ],
            'ACCOUNT_CREATED',
            'Account created successfully. You can sign in with your phone number.',
            201
        );
    }

    /**
     * Verify user email
     */
    public function verifyEmail(Request $request): JsonResponse
    {
        $token = $request->input('token');

        // Find the verification token
        $verificationToken = EmailVerificationToken::where('token', $token)->first();

        if (! $verificationToken) {
            return $this->errorResponse("INVALID_VERIFICATION_TOKEN", 'Invalid verification token.', 403);
        }

        // Check if token is expired
        if ($verificationToken->isExpired()) {
            $verificationToken->delete();
            return $this->errorResponse("VERIFICATION_TOKEN_EXPIRED", 'Verification token has expired. Please request a new one.', 410);
        }

        // Get the user
        $user = $verificationToken->user;

        if (! $user) {
            $verificationToken->delete();
            return $this->errorResponse("USER_NOT_FOUND", 'User not found.', 404);
        }

        if ($user->hasVerifiedEmail()) {
            $verificationToken->delete();
            return $this->successResponse(null, 'EMAIL_ALREADY_VERIFIED', 'Email already verified.');
        }

        // Verify the email
        $user->markEmailAsVerified();

        // Delete the used token
        $verificationToken->delete();

        // Clean up any other expired tokens for this user
        EmailVerificationToken::where('user_id', $user->id)
            ->where('expires_at', '<', Carbon::now())
            ->delete();

        Log::info('Email verified', [
            'user_id' => $user->id,
            'email' => $user->email,
        ]);
        $this->logService->log([
            'type' => 'auth',
            'category' => 'auth',
            'action' => 'email.verified',
            'description' => 'Email verified',
            'actor_id' => null,
            'subject_type' => 'user',
            'subject_id' => $user->id,
            'status' => 'success',
            'meta' => ['email' => $user->email],
        ]);

        return $this->successResponse(
            [
                'user' => [
                    'id' => $user->id,
                    'email' => $user->email,
                    'full_name' => $user->first_name . ' ' . $user->last_name,
                    'email_verified' => true,
                    'is_active' => (bool) $user->is_active,
                ]
            ],
            'EMAIL_VERIFIED_SUCCESSFULLY',
            $user->is_active
                ? 'Email verified successfully.'
                : 'Email verified successfully. Your account is pending administrator approval before you can log in.'
        );
    }

    /**
     * Resend email verification notification
     */
    public function resendVerification(Request $request): JsonResponse
    {
        $email = $request->input('email');
        $user = User::query()->where('email', $email)->first();

        if (! $user) {
            return $this->errorResponse('USER_NOT_FOUND', 'User not found.', 404);
        }

        if ($user->hasVerifiedEmail()) {
            return $this->errorResponse('EMAIL_ALREADY_VERIFIED', 'Email already verified.', 400);
        }

        $key = 'resend-verification:' . $email;

        if (RateLimiter::tooManyAttempts($key, 3)) {
            return $this->errorResponse('TOO_MANY_ATTEMPTS', 'Too many attempts. Please try again later.', 429);
        }

        RateLimiter::hit($key, 60);

        $user->sendEmailVerificationNotification();

        $this->logService->log([
            'type' => 'auth',
            'category' => 'auth',
            'action' => 'email.resend_verification',
            'description' => 'Verification email resent',
            'actor_id' => null,
            'subject_type' => 'user',
            'subject_id' => $user->id,
            'request_method' => 'POST',
            'ip' => $request->ip(),
            'status' => 'success',
            'meta' => ['email' => $email],
        ]);

        return $this->successResponse(null, 'VERIFICATION_EMAIL_SENT_SUCCESSFULLY', 'Verification email sent successfully.');
    }

    /**
     * Send password reset link
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $email = $request->input('email');
        $key = 'forgot-password:' . $email;

        if (RateLimiter::tooManyAttempts($key, 3)) {
            return $this->errorResponse('TOO_MANY_ATTEMPTS', 'Too many attempts. Please try again later.', 429);
        }

        RateLimiter::hit($key, 60);

        $status = Password::sendResetLink(['email' => $email]);

        if ($status === Password::RESET_LINK_SENT) {
            Log::info('Password reset link sent', [
                'email' => $email,
            ]);
            $this->logService->log([
                'type' => 'auth',
                'category' => 'auth',
                'action' => 'password.forgot',
                'description' => 'Password reset link sent',
                'actor_id' => null,
                'request_method' => 'POST',
                'ip' => $request->ip(),
                'status' => 'success',
                'meta' => ['identifier' => $email],
            ]);

            return $this->successResponse(null, 'PASSWORD_RESET_LINK_SENT_SUCCESSFULLY', 'Password reset link sent to your email.');
        }

        Log::warning('Failed to send password reset link', [
            'email' => $email,
            'status' => $status,
        ]);

        return $this->errorResponse('UNABLE_TO_SEND_PASSWORD_RESET_LINK', 'Unable to send password reset link. Please try again.', 500);
    }

    /**
     * Reset user password
     */
    public function resetPassword(Request $request): JsonResponse
    {
        $credentials = $request->only('email', 'password', 'password_confirmation', 'token');

        $status = Password::reset($credentials, function (User $user, string $password) {
            $user->forceFill([
                'password' => Hash::make($password),
            ])->save();

            // Send confirmation email
            $user->notify(new PasswordResetSuccessNotification);

            Log::info('Password reset successfully', [
                'user_id' => $user->id,
                'email' => $user->email,
            ]);
            $this->logService->log([
                'type' => 'auth',
                'category' => 'auth',
                'action' => 'password.reset',
                'description' => 'Password reset successfully',
                'actor_id' => null,
                'subject_type' => 'user',
                'subject_id' => $user->id,
                'request_method' => 'POST',
                'status' => 'success',
                'meta' => ['email' => $user->email],
            ]);
        });

        if ($status === Password::PASSWORD_RESET) {
            return $this->successResponse(null, 'PASSWORD_RESET_SUCCESSFULLY', 'Password has been reset successfully.');
        }

        Log::warning('Password reset failed', [
            'email' => $request->input('email'),
            'status' => $status,
        ]);

        return $this->errorResponse('PASSWORD_RESET_FAILED', $this->getPasswordResetError($status), 400);
    }

    /**
     * Cache key for password change code (authenticated user).
     */
    private const PASSWORD_CHANGE_CODE_CACHE_KEY = 'password_change_code:%d';

    /**
     * Password change code expiry in minutes.
     */
    private const PASSWORD_CHANGE_CODE_EXPIRE_MINUTES = 15;

    /**
     * Request a 5-digit code to be sent via email for changing password (authenticated user).
     */
    public function requestPasswordChangeCode(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = Auth::guard('api')->user();

        if (! $user) {
            return $this->errorResponse('UNAUTHENTICATED', 'Unauthenticated.', 401);
        }

        $key = 'password-change-code:' . $user->id;

        if (RateLimiter::tooManyAttempts($key, 3)) {
            return $this->errorResponse('TOO_MANY_ATTEMPTS', 'Too many attempts. Please try again later.', 429);
        }

        RateLimiter::hit($key, 60);

        $code = Str::padLeft((string) random_int(0, 99999), 5, '0');
        $cacheKey = sprintf(self::PASSWORD_CHANGE_CODE_CACHE_KEY, $user->id);
        Cache::put($cacheKey, $code, now()->addMinutes(self::PASSWORD_CHANGE_CODE_EXPIRE_MINUTES));

        $user->notify(new PasswordChangeCodeNotification($code));

        Log::info('Password change code sent', ['user_id' => $user->id]);
        $this->logService->log([
            'type' => 'auth',
            'category' => 'auth',
            'action' => 'password.request_code',
            'description' => 'Password change code requested',
            'actor_id' => $user->id,
            'actor_type' => 'user',
            'user_type' => $user->type,
            'subject_type' => 'user',
            'subject_id' => $user->id,
            'request_method' => 'POST',
            'ip' => $request->ip(),
            'status' => 'success',
        ]);

        return $this->successResponse(
            null,
            'PASSWORD_CHANGE_CODE_SENT',
            'A 5-digit verification code has been sent to your email. Use it to change your password within ' . self::PASSWORD_CHANGE_CODE_EXPIRE_MINUTES . ' minutes.'
        );
    }

    /**
     * Change password (authenticated user): requires current password, new password + confirmation, and 5-digit code from email.
     */
    public function changePassword(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = Auth::guard('api')->user();

        if (! $user) {
            return $this->errorResponse('UNAUTHENTICATED', 'Unauthenticated.', 401);
        }

        $currentPassword = $request->input('current_password');
        $newPassword = $request->input('password');
        $code = $request->input('code');

        if (! Hash::check($currentPassword, $user->password)) {
            return $this->errorResponse('INVALID_CURRENT_PASSWORD', 'Current password is incorrect.', 400);
        }

        $cacheKey = sprintf(self::PASSWORD_CHANGE_CODE_CACHE_KEY, $user->id);
        $storedCode = Cache::get($cacheKey);

        if (! $storedCode || (string) $code !== (string) $storedCode) {
            return $this->errorResponse('INVALID_OR_EXPIRED_CODE', 'The verification code is invalid or has expired. Request a new code.', 400);
        }

        $user->forceFill([
            'password' => Hash::make($newPassword),
        ])->save();

        Cache::forget($cacheKey);

        $user->notify(new PasswordResetSuccessNotification);

        Log::info('Password changed successfully (authenticated)', [
            'user_id' => $user->id,
            'email' => $user->email,
        ]);
        $this->logService->log([
            'type' => 'auth',
            'category' => 'auth',
            'action' => 'password.change',
            'description' => 'Password changed (authenticated user)',
            'actor_id' => $user->id,
            'actor_type' => 'user',
            'user_type' => $user->type,
            'subject_type' => 'user',
            'subject_id' => $user->id,
            'request_method' => 'POST',
            'ip' => $request->ip(),
            'status' => 'success',
        ]);

        return $this->successResponse(null, 'PASSWORD_CHANGED_SUCCESSFULLY', 'Your password has been changed successfully.');
    }

    /**
     * Handle failed login attempt
     */
    private function handleFailedLogin(User $user, Request $request): void
    {
        $newAttempts = $user->failed_login_attempts + 1;

        $updateData = [
            'failed_login_attempts' => $newAttempts,
            'last_failed_login_at' => Carbon::now(),
        ];

        // Send notification after MAX_FAILED_ATTEMPTS (only once)
        if ($newAttempts >= self::MAX_FAILED_ATTEMPTS && ! $user->failed_login_notified) {
            $updateData['failed_login_notified'] = true;

            $user->notify(new FailedLoginAttemptNotification(
                $request->ip(),
                $request->userAgent() ?? 'Unknown',
                Carbon::now()->toDateTimeString()
            ));
        }

        // Single database update
        $user->update($updateData);
    }

    /**
     * Reset failed login attempts and notification flag on successful login.
     * last_failed_login_at is kept so the user (and "me" endpoint) can still see when they last had a failed attempt.
     */
    private function resetFailedLoginAttempts(User $user): void
    {
        if ($user->failed_login_attempts > 0 || $user->failed_login_notified) {
            $user->update([
                'failed_login_attempts' => 0,
                'failed_login_notified' => false,
            ]);
        }
    }

    /**
     * Check if account is locked due to too many failed attempts
     */
    private function isAccountLocked(User $user): bool
    {
        if ($user->failed_login_attempts < self::MAX_FAILED_ATTEMPTS_LOCKOUT) {
            return false;
        }

        if (! $user->last_failed_login_at) {
            return false;
        }

        $lockoutExpiry = $user->last_failed_login_at->addMinutes(self::LOCKOUT_DURATION_MINUTES);

        return Carbon::now()->lessThan($lockoutExpiry);
    }

    /**
     * Get remaining lockout minutes
     */
    private function getRemainingLockoutMinutes(User $user): int
    {
        if (! $user->last_failed_login_at) {
            return 0;
        }

        $lockoutExpiry = $user->last_failed_login_at->addMinutes(self::LOCKOUT_DURATION_MINUTES);
        $remainingMinutes = Carbon::now()->diffInMinutes($lockoutExpiry, false);

        return max(1, (int) ceil($remainingMinutes));
    }

    /**
     * Get password reset error message
     */
    private function getPasswordResetError(string $status): string
    {
        return match ($status) {
            Password::INVALID_TOKEN => 'Invalid or expired reset token.',
            Password::INVALID_USER => 'We could not find a user with that email address.',
            default => 'Unable to reset password. Please try again.',
        };
    }

    /**
     * Get user data for response. Includes basic profile and standard avatar object (id, url, width, height, size_kb).
     * can_access_directory is dynamically calculated from user_level_id (see User::$directoryAccessUserLevelIds).
     */
    private function userData(User $user): array
    {
        $roleIds = [];
        $roles = [];
        $permissions = [];

        try {
            if (! $user->relationLoaded('roles')) {
                $user->load('roles');
            }
            $roleIds = $user->roles->pluck('id')->map(fn ($id) => (int) $id)->values()->all();
            $roles = $user->roles->map(fn ($role) => [
                'id' => $role->id,
                'name' => $role->name,
                'display_name' => $role->display_name,
            ])->values()->all();
            $permissions = $user->getAllPermissions()->pluck('name')->values()->all();
        } catch (\Throwable) {
            // Spatie tables may be missing before migrate/seed
        }

        return [
            'id' => $user->id,
            'email' => $user->email,
            'first_name' => $user->first_name,
            'last_name' => $user->last_name,
            'full_name' => trim($user->first_name . ' ' . $user->last_name),
            'phone' => $user->phone,
            'position' => $user->position,
            'about' => $user->about,
            'type' => $user->type,
            'role_ids' => $roleIds,
            'roles' => $roles,
            'permissions' => $permissions,
            'avatar' => $user->getAvatarForApi(),
            'last_login_at' => $user->last_login_at?->toIso8601String(),
            'last_failed_login_at' => $user->last_failed_login_at?->toIso8601String(),
        ];
    }
}
