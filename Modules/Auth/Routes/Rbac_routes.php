<?php

use Illuminate\Support\Facades\Route;
use Modules\Auth\Http\Controllers\Api\V1\PermissionController;
use Modules\Auth\Http\Controllers\Api\V1\RoleController;

Route::group([
    'prefix' => 'api/{lang}/v1/website',
    'middleware' => ['auth:api', 'check-user-type:admin'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::get('roles', [RoleController::class, 'index'])
        ->middleware('permission:access.roles.view|access.admins.create|access.admins.update');
    Route::post('roles', [RoleController::class, 'store'])->middleware('permission:access.roles.create');
    Route::get('roles/{id}', [RoleController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:access.roles.view');
    Route::put('roles/{id}', [RoleController::class, 'update'])->where('id', '[0-9]+')->middleware('permission:access.roles.update');
    Route::delete('roles/{id}', [RoleController::class, 'destroy'])->where('id', '[0-9]+')->middleware('permission:access.roles.delete');

    Route::get('permissions', [PermissionController::class, 'index'])
        ->middleware('permission:access.permissions.view|access.roles.create|access.roles.update');
    Route::get('permissions/{id}', [PermissionController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:access.permissions.view');
});
