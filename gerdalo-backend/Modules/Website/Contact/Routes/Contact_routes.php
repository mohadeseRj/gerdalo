<?php

use Illuminate\Support\Facades\Route;
use Modules\Website\Contact\Http\Controllers\Api\V1\ContactController;
use Modules\Website\Contact\Http\Controllers\Api\V1\PublicContactController;
use Modules\Website\Contact\Http\Controllers\Api\V1\WebsiteMenuBadgesController;

/*
|--------------------------------------------------------------------------
| Public Contact API – no auth, rate limited by IP and email
|--------------------------------------------------------------------------
|
| Submit contact form: name, email, body, company_name, phone_number.
| Optional honeypot field "website_url" must be empty. Rate limits and
| validation are applied in the repository and request.
|
*/
Route::group([
    'prefix' => 'api/{lang}/v1/contact',
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::post('/', [PublicContactController::class, 'submit']);
});

/*
|--------------------------------------------------------------------------
| Admin Contact API (website editors) – full CRUD
|--------------------------------------------------------------------------
|
| List, show, update (read/replied/notes), and delete contact submissions.
|
*/
Route::group([
    'prefix' => 'api/{lang}/v1/website',
    'middleware' => ['auth:api', 'check-user-type:admin'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::get('menu-badges', WebsiteMenuBadgesController::class);
});

Route::group([
    'prefix' => 'api/{lang}/v1/website/contacts',
    'middleware' => ['auth:api', 'check-user-type:admin'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::get('/', [ContactController::class, 'index'])->middleware('permission:contact.view');
    Route::get('/{id}', [ContactController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:contact.view');
    Route::put('/{id}', [ContactController::class, 'update'])->where('id', '[0-9]+')->middleware('permission:contact.update');
    Route::delete('/{id}', [ContactController::class, 'destroy'])->where('id', '[0-9]+')->middleware('permission:contact.delete');
});
