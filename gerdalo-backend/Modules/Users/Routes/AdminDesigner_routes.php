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
        Route::get('locations', [\Modules\Users\Http\Controllers\Api\V1\MarketplaceAddressController::class, 'locations'])->middleware('permission:designers.view');
        Route::get('{id}', [AdminDesignerController::class, 'show'])->whereNumber('id')->middleware('permission:designers.view');
        Route::put('{id}/factor', [AdminDesignerController::class, 'factor'])
            ->whereNumber('id')->middleware('permission:panel.prices.update');
        Route::put('{id}/profile', [DesignerProfileController::class, 'updateByAdmin'])
            ->whereNumber('id')->middleware('permission:designers.profile.update');
        Route::controller(\Modules\Users\Http\Controllers\Api\V1\DesignerSeoController::class)->group(function () {
            Route::get('{id}/seo', 'show')->whereNumber('id')->middleware('permission:designers.view');
            Route::put('{id}/seo', 'update')->whereNumber('id')->middleware('permission:designers.profile.update');
            Route::post('seo-image', 'image')->middleware('permission:designers.profile.update');
        });
        Route::get('{id}/application', [\Modules\Users\Http\Controllers\Api\V1\SellerRequestController::class, 'review'])
            ->whereNumber('id')->middleware('permission:designers.view');
        Route::get('{id}/application/{file}', [\Modules\Users\Http\Controllers\Api\V1\SellerRequestController::class, 'reviewFile'])
            ->whereNumber('id')->whereUuid('file')->middleware('permission:designers.view');
        foreach (['approve', 'reject', 'disable', 'enable', 'repair', 'block'] as $action) {
            Route::post("{id}/$action", [AdminDesignerController::class, 'transition'])
                ->whereNumber('id')->defaults('action', $action)->middleware('permission:designers.'.(in_array($action, ['repair', 'block']) ? 'reject' : $action));
        }
        Route::middleware('permission:panel.content.update')->controller(\Modules\Users\Http\Controllers\Api\V1\SellerGuideController::class)->group(function () {
            Route::get('guide', 'admin');
            Route::post('guide', 'save');
        });
        Route::put('registration-fee', [\Modules\Users\Http\Controllers\Api\V1\SellerGuideController::class, 'fee'])
            ->middleware('permission:panel.prices.update');
    });

require __DIR__.'/PublicDesigner_routes.php';

Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin'])->prefix('api/v1/admin')->group(function () {
    Route::prefix('studio-works')->middleware('permission:designers.designs.view')
        ->controller(\Modules\Catalog\Http\Controllers\StudioWorkController::class)->group(function () {
            Route::get('/', 'index');
            Route::get('preview/{id}', 'preview')->whereNumber('id');
            Route::get('{id}', 'show')->whereNumber('id');
            Route::post('{id}/decision', 'decide')->whereNumber('id');
            Route::post('{id}/control', 'control')->whereNumber('id');
            Route::post('topics', 'topics')->middleware('permission:panel.content.update');
            Route::get('topics', 'topicList')->middleware('permission:panel.content.update');
            Route::prefix('brand')->middleware('permission:catalog.products.create')
                ->controller(\Modules\Catalog\Http\Controllers\StudioBrandController::class)->group(function () {
                    Route::get('terms', 'terms');
                    Route::post('activate', 'activate')->middleware('permission:catalog.products.publish');
                    Route::post('upload', 'upload')->middleware('throttle:10,1,studio-brand-upload');
                    Route::get('options', 'options');
                    Route::post('/', 'save');
                    Route::put('{id}', 'save')->whereNumber('id');
                    Route::post('{id}/submit', 'submit')->whereNumber('id');
                });
        });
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
