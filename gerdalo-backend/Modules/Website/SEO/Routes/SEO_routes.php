<?php

use Illuminate\Support\Facades\Route;
use Modules\Website\SEO\Http\Controllers\Api\V1\PublicSeoController;
use Modules\Website\SEO\Http\Controllers\Api\V1\SeoStaticPageController;
use Modules\Website\SEO\Http\Controllers\Api\V1\SeoPatternController;
use Modules\Website\SEO\Http\Controllers\Api\V1\SeoOverrideController;
use Modules\Website\SEO\Http\Controllers\Api\V1\SeoSettingsController;
use Modules\Website\SEO\Http\Controllers\Api\V1\SeoRedirectController;

/*
|--------------------------------------------------------------------------
| Public SEO API – no auth
|--------------------------------------------------------------------------
|
| Get SEO data for any page (static or dynamic). Get global settings and redirects.
|
*/
Route::group([
    'prefix' => 'api/{lang}/v1/seo',
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::get('/', [PublicSeoController::class, 'show']);
    Route::get('/settings', [PublicSeoController::class, 'settings']);
    Route::get('/robots.txt', [PublicSeoController::class, 'robotsTxt']);
    Route::get('/redirects', [PublicSeoController::class, 'redirects']);
});

/*
|--------------------------------------------------------------------------
| Admin SEO API – admin
|--------------------------------------------------------------------------
*/
Route::group([
    'prefix' => 'api/{lang}/v1/website/seo',
    'middleware' => ['auth:api', 'check-user-type:admin'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    // Static pages
    Route::get('/pages', [SeoStaticPageController::class, 'index'])->middleware('permission:seo.data.view');
    Route::get('/pages/{slug}', [SeoStaticPageController::class, 'show'])->where('slug', '[a-z0-9\-]+')->middleware('permission:seo.data.view');
    Route::put('/pages/{slug}', [SeoStaticPageController::class, 'update'])->where('slug', '[a-z0-9\-]+')->middleware('permission:seo.data.update');

    // Patterns (blog_category, blog_post)
    Route::get('/patterns', [SeoPatternController::class, 'index'])->middleware('permission:seo.data.view');
    Route::get('/patterns/{type}', [SeoPatternController::class, 'show'])->where('type', 'blog_category|blog_post')->middleware('permission:seo.data.view');
    Route::put('/patterns/{type}', [SeoPatternController::class, 'update'])->where('type', 'blog_category|blog_post')->middleware('permission:seo.data.update');

    // Overrides (per blog category or blog post)
    Route::get('/overrides/{entityType}/{entityId}', [SeoOverrideController::class, 'show'])
        ->where('entityType', 'blog_category|blog_post')->where('entityId', '[0-9]+')->middleware('permission:seo.data.view');
    Route::put('/overrides/{entityType}/{entityId}', [SeoOverrideController::class, 'update'])
        ->where('entityType', 'blog_category|blog_post')->where('entityId', '[0-9]+')->middleware('permission:seo.data.update');
    Route::delete('/overrides/{entityType}/{entityId}', [SeoOverrideController::class, 'destroy'])
        ->where('entityType', 'blog_category|blog_post')->where('entityId', '[0-9]+')->middleware('permission:seo.data.update');

    // Global settings
    Route::get('/settings', [SeoSettingsController::class, 'show'])->middleware('permission:seo.settings.view');
    Route::put('/settings', [SeoSettingsController::class, 'update'])->middleware('permission:seo.settings.update');
    Route::post('/settings/favicon', [SeoSettingsController::class, 'uploadFavicon'])->middleware('permission:seo.settings.update');
    Route::delete('/settings/favicon', [SeoSettingsController::class, 'deleteFavicon'])->middleware('permission:seo.settings.update');

    // Redirects
    Route::get('/redirects', [SeoRedirectController::class, 'index'])->middleware('permission:seo.redirects.view');
    Route::post('/redirects', [SeoRedirectController::class, 'store'])->middleware('permission:seo.redirects.create');
    Route::get('/redirects/{id}', [SeoRedirectController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:seo.redirects.view');
    Route::put('/redirects/{id}', [SeoRedirectController::class, 'update'])->where('id', '[0-9]+')->middleware('permission:seo.redirects.update');
    Route::delete('/redirects/{id}', [SeoRedirectController::class, 'destroy'])->where('id', '[0-9]+')->middleware('permission:seo.redirects.delete');
});
