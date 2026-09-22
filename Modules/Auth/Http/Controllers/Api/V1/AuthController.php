<?php

namespace Modules\Auth\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Auth\Http\Requests\Api\V1\ChangePasswordRequest;
use Modules\Auth\Http\Requests\Api\V1\ForgotPasswordRequest;
use Modules\Auth\Http\Requests\Api\V1\LoginRequest;
use Modules\Auth\Http\Requests\Api\V1\RegisterRequest;
use Modules\Auth\Http\Requests\Api\V1\ResendVerificationRequest;
use Modules\Auth\Http\Requests\Api\V1\ResetPasswordRequest;
use Modules\Auth\Http\Requests\Api\V1\VerifyEmailRequest;
use Modules\Auth\Repositories\AuthRepo;

class AuthController extends BaseApiController
{
    /**
     * Handle user login
     */
    public function login(LoginRequest $request, AuthRepo $repo): JsonResponse
    {
        return $repo->login($request);
    }

    /**
     * Handle user logout
     */
    public function logout(Request $request, AuthRepo $repo): JsonResponse
    {
        return $repo->logout($request);
    }

    /**
     * Handle user registration
     */
    public function register(RegisterRequest $request, AuthRepo $repo): JsonResponse
    {
        return $repo->register($request);
    }

    /**
     * Verify user email
     */
    public function verifyEmail(VerifyEmailRequest $request, AuthRepo $repo): JsonResponse
    {
        return $repo->verifyEmail($request);
    }

    /**
     * Resend email verification link
     */
    public function resendVerification(ResendVerificationRequest $request, AuthRepo $repo): JsonResponse
    {
        return $repo->resendVerification($request);
    }

    /**
     * Send password reset link
     */
    public function forgotPassword(ForgotPasswordRequest $request, AuthRepo $repo): JsonResponse
    {
        return $repo->forgotPassword($request);
    }

    /**
     * Reset user password
     */
    public function resetPassword(ResetPasswordRequest $request, AuthRepo $repo): JsonResponse
    {
        return $repo->resetPassword($request);
    }

    /**
     * Get authenticated user
     */
    public function me(AuthRepo $repo): JsonResponse
    {
        return $repo->me();
    }

    /**
     * Request a 5-digit code via email to change password (authenticated user).
     */
    public function requestPasswordChangeCode(Request $request, AuthRepo $repo): JsonResponse
    {
        return $repo->requestPasswordChangeCode($request);
    }

    /**
     * Change password (authenticated user): current password + new password + confirmation + 5-digit code from email.
     */
    public function changePassword(ChangePasswordRequest $request, AuthRepo $repo): JsonResponse
    {
        return $repo->changePassword($request);
    }
}
