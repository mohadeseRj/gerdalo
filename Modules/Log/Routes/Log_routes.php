<?php

use Illuminate\Support\Facades\Route;
use Modules\Log\Http\Controllers\Api\V1\LogController;

/*
|--------------------------------------------------------------------------
| Log API Routes (Webmaster only)
|--------------------------------------------------------------------------
*/

Route::group([
    'prefix' => 'api/{lang}/v1/webmaster',
    'middleware' => ['auth:api', 'check-user-type:webmaster'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::get('logs', [LogController::class, 'index'])->name('webmaster.logs.index');
    Route::get('logs/actions', [LogController::class, 'actionList'])->name('webmaster.logs.actions');
});
