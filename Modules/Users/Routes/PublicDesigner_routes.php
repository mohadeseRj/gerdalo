<?php

use Illuminate\Support\Facades\Route;
use Modules\Users\Http\Controllers\Api\V1\DesignerProfileController;

Route::middleware('api')->get('api/v1/designers/{slug}', [DesignerProfileController::class, 'publicProfile']);
