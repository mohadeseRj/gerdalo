<?php

use Illuminate\Support\Facades\Route;
use Modules\Catalog\Http\Controllers\AdminDesignerProductReviewController;
use Modules\Catalog\Http\Controllers\DesignController;
use Modules\Catalog\Http\Controllers\DesignerProductController;
use Modules\Catalog\Http\Controllers\DesignerProductTypeController;
use Modules\Catalog\Http\Controllers\ManageTaxonomyController;
use Modules\Users\Http\Controllers\Api\V1\AdminDesignerController;
use Modules\Users\Http\Controllers\Api\V1\DesignerAccountController;
use Modules\Users\Http\Controllers\Api\V1\DesignerProfileController;
use Modules\Users\Http\Middleware\EnsureDesignerAccess;
use Modules\Users\Support\DesignerAccess;

Route::middleware(['set-locale', 'api'])->prefix('api/{lang}/v1/designer')->group(function () {
    Route::post('auth/register', [DesignerAccountController::class, 'register'])->middleware('throttle:5,1,designer-register');
    Route::post('auth/login', [DesignerAccountController::class, 'login'])->middleware('throttle:12,1,designer-login');
    Route::middleware(['auth:api', EnsureDesignerAccess::class])->group(function () {
        Route::get('terms', [DesignerAccountController::class, 'terms']);
        Route::post('terms', [DesignerAccountController::class, 'acceptTerms'])
            ->middleware('permission:'.DesignerAccess::TERMS)->name('designer.terms.accept');
        Route::get('profile', [DesignerProfileController::class, 'own']);
        Route::put('profile', [DesignerProfileController::class, 'updateOwn']);
        Route::get('dashboard', [DesignerProfileController::class, 'dashboard']);
        Route::get('product-types', [DesignerProductTypeController::class, 'available']);
        Route::get('product-models', [DesignerProductController::class, 'choices']);
        Route::get('products', [DesignerProductController::class, 'index']);
        Route::post('products', [DesignerProductController::class, 'save']);
        Route::get('products/{product}', [DesignerProductController::class, 'show'])->whereNumber('product');
        Route::put('products/{product}', [DesignerProductController::class, 'save'])->whereNumber('product');
        Route::delete('products/{product}', [DesignerProductController::class, 'destroy'])->whereNumber('product');
        Route::post('products/{product}/submit', [DesignerProductController::class, 'submit'])->whereNumber('product');
        Route::put('products/{product}/taxonomies', [DesignerProductController::class, 'updateTaxonomies'])
            ->whereNumber('product')->middleware('throttle:30,1,studio-taxonomy');
        foreach (['collection', 'tag'] as $type) {
            Route::get("$type"."s", [ManageTaxonomyController::class, 'index'])->defaults('type', $type);
            Route::get("$type"."s/products", [ManageTaxonomyController::class, 'choices'])->defaults('type', $type);
            Route::get("$type"."s/{id}", [ManageTaxonomyController::class, 'show'])->whereNumber('id')->defaults('type', $type);
            Route::middleware('throttle:30,1,studio-taxonomy')->group(function () use ($type) {
                Route::post("$type"."s", [ManageTaxonomyController::class, 'save'])->defaults('type', $type);
                Route::put("$type"."s/{id}", [ManageTaxonomyController::class, 'save'])->whereNumber('id')->defaults('type', $type);
                Route::delete("$type"."s/{id}", [ManageTaxonomyController::class, 'destroy'])->whereNumber('id')->defaults('type', $type);
            });
        }
        Route::get('designs', [DesignController::class, 'index']);
        Route::get('designs/{design}', [DesignController::class, 'show'])->whereNumber('design');
        Route::post('designs', [DesignController::class, 'upload'])->middleware('throttle:10,1,designer-upload');
        Route::post('designs/{design}/versions', [DesignController::class, 'upload'])->whereNumber('design')->middleware('throttle:10,1,designer-upload');
        Route::get('designs/{design}/versions/{version}/preview', [DesignController::class, 'preview'])->whereNumber(['design', 'version']);
        Route::get('designs/{design}/versions/{version}/download', [DesignController::class, 'download'])->whereNumber(['design', 'version']);
    });
});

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

Route::middleware('api')->get('api/v1/designers/{slug}', [DesignerProfileController::class, 'publicProfile']);

Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin'])->prefix('api/v1/admin')->group(function () {
    Route::middleware('permission:designers.products.view')->group(function () {
        Route::get('designer-products', [AdminDesignerProductReviewController::class, 'index']);
        Route::get('designer-products/{product}', [AdminDesignerProductReviewController::class, 'show'])->whereNumber('product');
    });
    foreach (['approve', 'reject', 'reopen'] as $action) {
        Route::post("designer-products/{product}/$action", [DesignerProductController::class, 'decide'])
            ->whereNumber('product')->defaults('action', $action)->middleware("permission:designers.products.$action");
    }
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
