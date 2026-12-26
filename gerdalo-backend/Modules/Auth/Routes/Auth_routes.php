<?php

use Illuminate\Support\Facades\Route;
use Modules\Auth\Http\Controllers\Api\V1\AuthController;
use Modules\Auth\Http\Controllers\Api\V1\MarketplaceOtpController;

Route::group([
    'prefix' => 'api/{lang}/v1/auth',
    'middleware' => ['set-locale', 'api'],
], function () {

    // ========================================
    // Public Routes (No Authentication)
    // ========================================

    Route::get('otp/messages', [MarketplaceOtpController::class, 'messages']);
    Route::post('otp/send', [MarketplaceOtpController::class, 'send'])->middleware('throttle:otp-send');
    Route::post('otp/verify', [MarketplaceOtpController::class, 'verify'])->middleware('throttle:otp-verify');
    Route::post('otp/cancel', [MarketplaceOtpController::class, 'cancel'])->middleware('throttle:20,1');

    // Email Verification
    Route::post('email/verify', [AuthController::class, 'verifyEmail'])
        ->name('verification.verify');

    Route::post('email/resend', [AuthController::class, 'resendVerification']);

    // Authentication
    Route::post('panel/login', \Modules\Auth\Http\Controllers\Api\V1\PanelLoginController::class)->middleware('throttle:12,1');
    Route::post('login', [AuthController::class, 'login']);

    // Password Reset
    Route::post('forgot-password', [AuthController::class, 'forgotPassword']);

    Route::post('reset-password', [AuthController::class, 'resetPassword']);

    // ========================================
    // Protected Routes (Authentication Required)
    // ========================================

    Route::middleware(['auth:api', 'ensure-user-active'])->group(function () {
        Route::post('panel/activity', fn () => response()->noContent())->middleware('check-user-type:admin');
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);

        // Change password (authenticated): request code then submit current + new password + code
        Route::post('password/request-code', [AuthController::class, 'requestPasswordChangeCode'])
            ->name('auth.password.request-code');
        Route::post('password/change', [AuthController::class, 'changePassword'])
            ->name('auth.password.change');
    });
});
