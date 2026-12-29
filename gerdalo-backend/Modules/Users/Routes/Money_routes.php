<?php

use Illuminate\Support\Facades\Route;
use Modules\Users\Http\Controllers\Api\V1\DesignerEarningsController;
use Modules\Users\Http\Controllers\Api\V1\SettlementPanelController;
use Modules\Users\Http\Middleware\EnsureEarningsAccess;

Route::middleware(['set-locale', 'api', 'auth:api', EnsureEarningsAccess::class])->prefix('api/{lang}/v1/designer')
    ->controller(DesignerEarningsController::class)->group(function () {
        Route::get('earnings', 'show');
        Route::post('earnings/payouts', 'request')->middleware('throttle:20,1,payout');
        Route::delete('earnings/payouts/{id}', 'cancel')->whereNumber('id');
        Route::post('earnings/bank/code', 'code')->middleware('throttle:10,1,bank-code');
        Route::post('earnings/bank', 'bank')->middleware('throttle:10,1,bank-change');
        Route::get('stop-request', 'stopState');
        Route::post('stop-request', 'stop')->middleware('throttle:5,1,stop-request');
    });

Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin', 'permission:panel.settlements.view'])
    ->prefix('api/v1/admin/settlements')->controller(SettlementPanelController::class)->group(function () {
        Route::get('payouts', 'payouts');
        Route::get('bank-changes', 'bankChanges');
        Route::get('holds', 'holds');
        Route::get('designers', 'designers');
        Route::middleware('permission:panel.settlements.approve')->group(function () {
            Route::post('payouts/{id}/{action}', 'payout')->whereNumber('id')->whereIn('action', ['start', 'paid', 'reject']);
            Route::post('bank-changes/{id}/{action}', 'bankChange')->whereNumber('id')->whereIn('action', ['approve', 'reject']);
            Route::post('holds/{id}/{action}', 'hold')->whereNumber('id')->whereIn('action', ['release', 'keep']);
            Route::post('works/{id}/release-income', 'releaseWork')->whereNumber('id');
        });
        Route::middleware('permission:panel.settlements.update')->group(function () {
            Route::post('designers/{id}/waive', 'waive')->whereNumber('id');
            Route::post('designers/{id}/adjust', 'adjust')->whereNumber('id');
        });
    });
