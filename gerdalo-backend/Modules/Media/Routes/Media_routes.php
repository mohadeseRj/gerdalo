<?php

use Illuminate\Support\Facades\Route;
use Modules\Media\Http\Controllers\Api\V1\MediaController;

/*
|--------------------------------------------------------------------------
| Media API Routes
|--------------------------------------------------------------------------
|
| Same pattern as other API modules: api/{lang}/v1/media
|
*/

Route::group([
    'prefix' => 'api/{lang}/v1/media',
    'middleware' => ['set-locale', 'api'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::post('/upload', [MediaController::class, 'upload'])->name('media.upload')->middleware('auth:api');
    Route::delete('/{id}', [MediaController::class, 'destroy'])->name('media.destroy')->middleware('auth:api');
    Route::get('/', [MediaController::class, 'index'])->name('media.index')->middleware('auth:api');
    Route::get('/{id}', [MediaController::class, 'show'])->name('media.show')->middleware('auth:api');
});
