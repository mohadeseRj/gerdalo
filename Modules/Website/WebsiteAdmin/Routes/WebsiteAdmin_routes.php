<?php

use Illuminate\Support\Facades\Route;
use Modules\Website\WebsiteAdmin\Http\Controllers\Api\V1\WebsiteAdminController;

/*
|--------------------------------------------------------------------------
| Website Admin API Routes
|--------------------------------------------------------------------------
|
| CRUD for platform admins (type=admin). Used for public website
| content management (e.g. blog). Only admins can access these routes.
|
*/

Route::group([
    'prefix' => 'api/{lang}/v1/website/admins',
    'middleware' => ['auth:api', 'check-user-type:admin'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::get('/', [WebsiteAdminController::class, 'index']);
    Route::post('/', [WebsiteAdminController::class, 'store']);
    Route::get('/{id}', [WebsiteAdminController::class, 'show'])->where('id', '[0-9]+');
    Route::put('/{id}', [WebsiteAdminController::class, 'update'])->where('id', '[0-9]+');
    Route::delete('/{id}', [WebsiteAdminController::class, 'destroy'])->where('id', '[0-9]+');
});
