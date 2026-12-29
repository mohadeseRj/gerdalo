<?php

use Illuminate\Support\Facades\Route;
use Modules\Users\Http\Controllers\Api\V1\DesignerDirectoryController;
use Modules\Users\Http\Controllers\Api\V1\PublicDesignerPageController;

Route::middleware('api')->get('api/v1/designers/{slug}', [PublicDesignerPageController::class, 'show']);
Route::middleware('api')->get('api/v1/designers/{slug}/works', [PublicDesignerPageController::class, 'works']);
Route::middleware('api')->get('api/v1/designers-sitemap', [PublicDesignerPageController::class, 'sitemap']);
Route::middleware('api')->get('api/v1/designers', DesignerDirectoryController::class);
Route::middleware('api')->get('api/v1/seller-guide', [\Modules\Users\Http\Controllers\Api\V1\SellerGuideController::class, 'show']);
