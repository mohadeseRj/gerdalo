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
| Admin SEO API – website_editor
|--------------------------------------------------------------------------
*/
Route::group([
    'prefix' => 'api/{lang}/v1/website/seo',
    'middleware' => ['auth:api', 'check-user-type:website_editor'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    // Static pages
    Route::get('/pages', [SeoStaticPageController::class, 'index']);
    Route::get('/pages/{slug}', [SeoStaticPageController::class, 'show'])->where('slug', '[a-z0-9\-]+');
    Route::put('/pages/{slug}', [SeoStaticPageController::class, 'update'])->where('slug', '[a-z0-9\-]+');

    // Patterns (blog_category, blog_post)
    Route::get('/patterns', [SeoPatternController::class, 'index']);
    Route::get('/patterns/{type}', [SeoPatternController::class, 'show'])->where('type', 'blog_category|blog_post');
    Route::put('/patterns/{type}', [SeoPatternController::class, 'update'])->where('type', 'blog_category|blog_post');

    // Overrides (per blog category or blog post)
    Route::get('/overrides/{entityType}/{entityId}', [SeoOverrideController::class, 'show'])
        ->where('entityType', 'blog_category|blog_post')->where('entityId', '[0-9]+');
    Route::put('/overrides/{entityType}/{entityId}', [SeoOverrideController::class, 'update'])
        ->where('entityType', 'blog_category|blog_post')->where('entityId', '[0-9]+');
    Route::delete('/overrides/{entityType}/{entityId}', [SeoOverrideController::class, 'destroy'])
        ->where('entityType', 'blog_category|blog_post')->where('entityId', '[0-9]+');

    // Global settings
    Route::get('/settings', [SeoSettingsController::class, 'show']);
    Route::put('/settings', [SeoSettingsController::class, 'update']);
    Route::post('/settings/favicon', [SeoSettingsController::class, 'uploadFavicon']);
    Route::delete('/settings/favicon', [SeoSettingsController::class, 'deleteFavicon']);

    // Redirects
    Route::get('/redirects', [SeoRedirectController::class, 'index']);
    Route::post('/redirects', [SeoRedirectController::class, 'store']);
    Route::get('/redirects/{id}', [SeoRedirectController::class, 'show'])->where('id', '[0-9]+');
    Route::put('/redirects/{id}', [SeoRedirectController::class, 'update'])->where('id', '[0-9]+');
    Route::delete('/redirects/{id}', [SeoRedirectController::class, 'destroy'])->where('id', '[0-9]+');
});
