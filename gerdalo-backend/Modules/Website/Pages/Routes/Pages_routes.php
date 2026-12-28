<?php

use Illuminate\Support\Facades\Route;
use Modules\Website\Pages\Http\Controllers\Api\V1\HomepageController;
use Modules\Website\Pages\Http\Controllers\Api\V1\PageController;
use Modules\Website\Pages\Http\Controllers\Api\V1\PublicPageController;
use Modules\Website\Pages\Http\Controllers\Api\V1\SiteContentController;

Route::middleware('api')->get('api/v1/home', [HomepageController::class, 'show']);
Route::middleware('api')->group(function () {
    Route::get('api/v1/home-designs', [SiteContentController::class, 'featured']);
    Route::get('api/v1/site-content/{key}', [SiteContentController::class, 'show']);
    Route::get('api/v1/site-media/{file}', [SiteContentController::class, 'media'])->where('file', '[a-f0-9-]{36}\.webp');
});
Route::prefix('api/v1/website/site-content')->middleware(['api', 'auth:api', 'check-user-type:admin'])->group(function () {
    Route::post('media', [SiteContentController::class, 'upload'])->middleware('permission:pages.update');
    Route::get('{key}', [SiteContentController::class, 'edit'])->middleware('permission:pages.view');
    Route::get('{key}/preview', [SiteContentController::class, 'preview'])->middleware('permission:pages.view');
    Route::put('{key}', [SiteContentController::class, 'update'])->middleware('permission:pages.update');
    Route::post('{key}/publish', [SiteContentController::class, 'publish'])->middleware('permission:pages.update');
});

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
    Route::get('/{id}', [PageController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:pages.view');
    Route::put('/{id}', [PageController::class, 'update'])->where('id', '[0-9]+')->middleware('permission:pages.update');
    Route::post('/{id}/photo', [PageController::class, 'uploadPhoto'])->where('id', '[0-9]+')->middleware('permission:pages.update');
    Route::delete('/{id}/photo', [PageController::class, 'deletePhoto'])->where('id', '[0-9]+')->middleware('permission:pages.update');
});
