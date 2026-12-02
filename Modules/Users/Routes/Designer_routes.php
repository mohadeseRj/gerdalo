<?php

use Illuminate\Support\Facades\Route;
use Modules\Users\Http\Controllers\Api\V1\AdminDesignerController;
use Modules\Users\Http\Controllers\Api\V1\DesignerAccountController;
use Modules\Users\Http\Controllers\Api\V1\DesignerProfileController;
use Modules\Users\Http\Middleware\EnsureDesignerAccess;
use Modules\Users\Support\DesignerAccess;

Route::middleware(['set-locale', 'api'])->prefix('api/{lang}/v1/designer')->group(function () {
    Route::post('auth/register', [DesignerAccountController::class, 'register'])->middleware('throttle:5,1,designer-register');
    Route::post('auth/login', [DesignerAccountController::class, 'login'])->middleware('throttle:12,1,designer-login');
    Route::middleware(['auth:api', EnsureDesignerAccess::class])->group(function () {
        Route::get('terms', [DesignerAccountController::class, 'terms']);
        Route::post('terms', [DesignerAccountController::class, 'acceptTerms'])
            ->middleware('permission:'.DesignerAccess::TERMS)->name('designer.terms.accept');
        Route::get('profile', [DesignerProfileController::class, 'own']);
        Route::put('profile', [DesignerProfileController::class, 'updateOwn']);
        Route::get('dashboard', [DesignerProfileController::class, 'dashboard']);
    });
});

Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin'])
    ->prefix('api/v1/admin/designers')->group(function () {
        Route::get('/', [AdminDesignerController::class, 'index'])->middleware('permission:designers.view');
        Route::get('{id}', [AdminDesignerController::class, 'show'])->whereNumber('id')->middleware('permission:designers.view');
        Route::put('{id}/profile', [DesignerProfileController::class, 'updateByAdmin'])
            ->whereNumber('id')->middleware('permission:designers.profile.update');
        foreach (['approve', 'reject', 'disable', 'enable'] as $action) {
            Route::post("{id}/$action", [AdminDesignerController::class, 'transition'])
                ->whereNumber('id')->defaults('action', $action)->middleware("permission:designers.$action");
        }
    });

Route::middleware('api')->get('api/v1/designers/{slug}', [DesignerProfileController::class, 'publicProfile']);
