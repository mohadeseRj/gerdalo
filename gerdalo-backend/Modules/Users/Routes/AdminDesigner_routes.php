<?php

use Illuminate\Support\Facades\Route;
use Modules\Catalog\Http\Controllers\Api\V1\AdminDesignerProductReviewController;
use Modules\Catalog\Http\Controllers\Api\V1\DesignController;
use Modules\Catalog\Http\Controllers\Api\V1\DesignerProductController;
use Modules\Catalog\Http\Controllers\Api\V1\DesignerProductTypeController;
use Modules\Users\Http\Controllers\Api\V1\AdminDesignerController;
use Modules\Users\Http\Controllers\Api\V1\DesignerProfileController;

Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin'])
    ->prefix('api/v1/admin/designers')->group(function () {
        Route::get('/', [AdminDesignerController::class, 'index'])->middleware('permission:designers.view');
        Route::get('{id}', [AdminDesignerController::class, 'show'])->whereNumber('id')->middleware('permission:designers.view');
        Route::put('{id}/profile', [DesignerProfileController::class, 'updateByAdmin'])
            ->whereNumber('id')->middleware('permission:designers.profile.update');
        foreach (['approve', 'reject', 'disable', 'enable'] as $action) {
            Route::post("{id}/$action", [AdminDesignerController::class, 'transition'])
                ->whereNumber('id')->defaults('action', $action)->middleware("permission:designers.$action");
        }
    });

require __DIR__.'/PublicDesigner_routes.php';

Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin'])->prefix('api/v1/admin')->group(function () {
    Route::middleware('permission:designers.products.view')->group(function () {
        Route::get('designer-products', [AdminDesignerProductReviewController::class, 'index']);
        Route::get('designer-products/{product}', [AdminDesignerProductReviewController::class, 'show'])->whereNumber('product');
    });
    foreach (['approve', 'reject', 'reopen'] as $action) {
        Route::post("designer-products/{product}/$action", [DesignerProductController::class, 'decide'])
            ->whereNumber('product')->defaults('action', $action)->middleware("permission:designers.products.$action");
    }
    Route::post('designer-products/{product}/approve-and-publish', [DesignerProductController::class, 'approveAndPublish'])
        ->whereNumber('product')->middleware(['permission:designers.products.approve', 'permission:catalog.products.publish']);
    Route::middleware('permission:designers.types.manage')->prefix('designer-product-types')->group(function () {
        Route::get('/', [DesignerProductTypeController::class, 'index']);
        Route::put('{type}', [DesignerProductTypeController::class, 'update']);
    });
    Route::middleware('permission:designers.designs.view')->prefix('designs')->name('admin.designs.')->group(function () {
        Route::get('{design}', [DesignController::class, 'show'])->whereNumber('design')->name('show');
        Route::get('{design}/versions/{version}/preview', [DesignController::class, 'preview'])->whereNumber(['design', 'version'])->name('preview');
        Route::get('{design}/versions/{version}/download', [DesignController::class, 'download'])->whereNumber(['design', 'version'])->name('download');
        foreach (['approve', 'reject'] as $action) {
            Route::post("{design}/versions/{version}/$action", [DesignController::class, 'review'])
                ->whereNumber(['design', 'version'])->defaults('action', $action)->middleware("permission:designers.designs.$action")->name($action);
        }
    });
});
