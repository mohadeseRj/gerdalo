<?php

\Illuminate\Support\Facades\Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin', 'permission:panel.users.view'])
    ->prefix('api/v1/admin/users')->controller(\Modules\Users\Http\Controllers\Api\V1\SupportUserController::class)->group(function () {
        Route::get('/', 'index');
        Route::get('{id}', 'show')->whereNumber('id');
        Route::post('{id}/{action}', 'change')->whereNumber('id')
            ->whereIn('action', ['identity', 'mobile-code', 'mobile', 'logout', 'disable', 'enable', 'delete'])
            ->middleware('permission:panel.users.update');
    });

use Illuminate\Support\Facades\Route;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Users\Http\Controllers\Api\V1\AdminMarketplaceNotificationController;
use Modules\Users\Http\Controllers\Api\V1\UserAvatarController;
use Modules\Users\Http\Controllers\Api\V1\UserProfileController;

require __DIR__.'/Designer_routes.php';
require __DIR__.'/AdminDesigner_routes.php';

Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin'])
    ->prefix('api/v1/admin/notifications')->controller(\Modules\Users\Http\Controllers\Api\V1\NoticeManagementController::class)->group(function () {
        Route::get('management', 'index');
        Route::put('templates/{event}', 'update');
        Route::post('retry/{id}', 'retry')->whereUuid('id')->middleware('throttle:20,1');
    });

Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin', 'permission:'.PermissionCatalog::SEND_NOTIFICATIONS])
    ->prefix('api/v1/admin/notifications')->controller(AdminMarketplaceNotificationController::class)->group(function () {
        Route::get('recipients', 'recipients');
        Route::post('/', 'store');
    });

Route::group([
    'prefix' => 'api/{lang}/v1/users',
    'middleware' => ['set-locale', 'api'],
], function () {
    Route::get('/profile/{user_id}', [UserProfileController::class, 'showPublic'])
        ->where('user_id', '[0-9]+')
        ->name('users.profile.show');

    Route::get('/avatar/{userId?}', [UserAvatarController::class, 'show'])->name('users.avatar.show');

    Route::middleware(['auth:api', 'ensure-user-active'])->group(function () {
        Route::post('/avatar', [UserAvatarController::class, 'upload'])->name('users.avatar.upload');
        Route::delete('/avatar', [UserAvatarController::class, 'destroy'])->name('users.avatar.destroy');
        Route::put('/profile', [UserProfileController::class, 'update'])->name('users.profile.update');
        Route::get('/settings', [UserProfileController::class, 'showSettings'])->name('users.settings.show');
        Route::put('/settings', [UserProfileController::class, 'updateSettings'])->name('users.settings.update');
    });
});
