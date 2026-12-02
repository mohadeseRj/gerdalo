<?php

use Illuminate\Support\Facades\Route;
use Modules\Website\Pages\Http\Controllers\Api\V1\HomepageController;
use Modules\Website\Pages\Http\Controllers\Api\V1\PageController;
use Modules\Website\Pages\Http\Controllers\Api\V1\PublicPageController;

Route::middleware('api')->get('api/v1/home', [HomepageController::class, 'show']);

/*
|--------------------------------------------------------------------------
| Public Pages API – read-only, no auth
|--------------------------------------------------------------------------
|
| Get page by slug. Frontend requests data by sending the slug.
|
*/
Route::group([
    'prefix' => 'api/{lang}/v1/pages',
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::get('slug/{slug}', [PublicPageController::class, 'showBySlug'])->where('slug', '[^/]+');
});

/*
|--------------------------------------------------------------------------
| Admin Pages API (website editors) – update content only
|--------------------------------------------------------------------------
|
| List pages, show one, update content (title, description, body).
| Pages are hard-added from backend/seeders; no create or delete API.
|
*/
Route::group([
    'prefix' => 'api/{lang}/v1/website/pages',
    'middleware' => ['auth:api', 'check-user-type:admin'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::get('/', [PageController::class, 'index'])->middleware('permission:pages.view');
    Route::middleware(['ensure-user-active', 'permission:pages.update'])->group(function () {
        Route::get('homepage-settings', [HomepageController::class, 'settings']);
        Route::put('homepage-settings', [HomepageController::class, 'update']);
    });
    Route::get('/{id}', [PageController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:pages.view');
    Route::put('/{id}', [PageController::class, 'update'])->where('id', '[0-9]+')->middleware('permission:pages.update');
    Route::post('/{id}/photo', [PageController::class, 'uploadPhoto'])->where('id', '[0-9]+')->middleware('permission:pages.update');
    Route::delete('/{id}/photo', [PageController::class, 'deletePhoto'])->where('id', '[0-9]+')->middleware('permission:pages.update');
});
