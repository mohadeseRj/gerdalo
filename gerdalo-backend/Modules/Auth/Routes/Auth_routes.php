<?php

use Illuminate\Support\Facades\Route;
use Modules\Auth\Http\Controllers\Api\V1\AuthController;

Route::group([
    'prefix' => 'api/{lang}/v1/auth',
    'middleware' => ['set-locale', 'api'],
], function () {

    // ========================================
    // Public Routes (No Authentication)
    // ========================================

    // Registration
    Route::post('register', [AuthController::class, 'register']);

    // Email Verification
    Route::post('email/verify', [AuthController::class, 'verifyEmail'])
        ->name('verification.verify');

    Route::post('email/resend', [AuthController::class, 'resendVerification']);

    // Authentication
    Route::post('login', [AuthController::class, 'login']);

    // Password Reset
    Route::post('forgot-password', [AuthController::class, 'forgotPassword']);

    Route::post('reset-password', [AuthController::class, 'resetPassword']);

    // ========================================
    // Protected Routes (Authentication Required)
    // ========================================

    Route::middleware(['auth:api', 'ensure-user-active'])->group(function () {
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);

        // Change password (authenticated): request code then submit current + new password + code
        Route::post('password/request-code', [AuthController::class, 'requestPasswordChangeCode'])
            ->name('auth.password.request-code');
        Route::post('password/change', [AuthController::class, 'changePassword'])
            ->name('auth.password.change');
    });
});
