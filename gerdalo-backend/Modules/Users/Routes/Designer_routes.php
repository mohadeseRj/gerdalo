<?php

use Illuminate\Support\Facades\Route;
use Modules\Auth\Http\Controllers\Api\V1\AuthController;
use Modules\Catalog\Http\Controllers\Api\V1\DesignController;
use Modules\Catalog\Http\Controllers\Api\V1\DesignerProductController;
use Modules\Catalog\Http\Controllers\Api\V1\DesignerProductTypeController;
use Modules\Catalog\Http\Controllers\ManageTaxonomyController;
use Modules\Users\Http\Controllers\Api\V1\DesignerAccountController;
use Modules\Users\Http\Controllers\Api\V1\DesignerApplicationController;
use Modules\Users\Http\Controllers\Api\V1\DesignerProfileController;
use Modules\Users\Http\Controllers\Api\V1\MarketplaceAddressController;
use Modules\Users\Http\Controllers\Api\V1\MarketplaceCommentController;
use Modules\Users\Http\Controllers\Api\V1\MarketplaceNotificationController;
use Modules\Users\Http\Controllers\Api\V1\MarketplaceOrderController;
use Modules\Users\Http\Controllers\Api\V1\MarketplaceProfileController;
use Modules\Users\Http\Controllers\Api\V1\MarketplaceWishlistController;
use Modules\Users\Http\Middleware\EnsureDesignerAccess;
use Modules\Users\Support\DesignerAccess;

Route::middleware(['set-locale', 'api', 'auth:api', 'ensure-user-active', 'check-user-type:customer,designer'])
    ->prefix('api/{lang}/v1/account')->group(function () {
        Route::get('profile', [MarketplaceProfileController::class, 'show']);
        Route::put('profile', [MarketplaceProfileController::class, 'update']);
        Route::post('logout-all', [MarketplaceProfileController::class, 'logoutAll']);
        Route::get('address-locations', [MarketplaceAddressController::class, 'locations']);
        Route::get('addresses', [MarketplaceAddressController::class, 'index']);
        Route::post('addresses', [MarketplaceAddressController::class, 'store'])->middleware('throttle:20,1,marketplace-addresses');
        Route::put('addresses/{address}', [MarketplaceAddressController::class, 'store'])->whereNumber('address');
        Route::put('addresses/{address}/default', [MarketplaceAddressController::class, 'makeDefault'])->whereNumber('address');
        Route::delete('addresses/{address}', [MarketplaceAddressController::class, 'destroy'])->whereNumber('address');
        Route::get('orders', [MarketplaceOrderController::class, 'index']);
        Route::get('comments', [MarketplaceCommentController::class, 'index']);
        Route::get('notifications', [MarketplaceNotificationController::class, 'index']);
        Route::get('notifications/unread', [MarketplaceNotificationController::class, 'unread']);
        Route::put('notifications/read-all', [MarketplaceNotificationController::class, 'readAll']);
        Route::put('notifications/{notification}/read', [MarketplaceNotificationController::class, 'markRead'])->whereUuid('notification');
        Route::get('wishlist', [MarketplaceWishlistController::class, 'index']);
        Route::get('wishlist/ids', [MarketplaceWishlistController::class, 'ids']);
        Route::put('wishlist/{product}', [MarketplaceWishlistController::class, 'store'])->whereNumber('product');
        Route::delete('wishlist/{product}', [MarketplaceWishlistController::class, 'destroy'])->whereNumber('product');
        Route::controller(\Modules\Users\Http\Controllers\Api\V1\MarketplaceFavoriteController::class)->group(function () {
            Route::get('favorites', 'index');
            Route::get('favorites/ids', 'ids');
            Route::put('favorites/{type}/{id}', 'store')->whereIn('type', ['ready', 'raw', 'design'])->whereNumber('id');
            Route::delete('favorites/{type}/{id}', 'destroy')->whereIn('type', ['ready', 'raw', 'design'])->whereNumber('id');
        });
        Route::controller(\Modules\Users\Http\Controllers\Api\V1\MarketplaceRestockController::class)->group(function () {
            Route::get('restock', 'index');
            Route::put('restock/{variant}', 'store')->whereNumber('variant')->middleware('throttle:30,1,restock');
            Route::delete('restock/{variant}', 'destroy')->whereNumber('variant');
        });
        Route::get('seller-application', [DesignerApplicationController::class, 'show']);
        Route::prefix('seller-application')->controller(\Modules\Users\Http\Controllers\Api\V1\SellerRequestController::class)->group(function () {
            Route::get('form', 'show');
            Route::put('draft', 'draft');
            Route::post('submit', 'submit')->middleware('throttle:10,1,seller-application');
            Route::post('files', 'upload')->middleware('throttle:30,1,seller-files');
            Route::get('files/{file}', 'ownFile')->whereUuid('file');
            Route::post('welcome', 'welcome');
            Route::post('name', 'checkName')->middleware('throttle:60,1,seller-name');
        });
    });

Route::get('api/v1/studio-gallery', [\Modules\Catalog\Http\Controllers\StudioWorkController::class, 'gallery'])->middleware('api');
Route::get('api/v1/studio-gallery/{id}', [\Modules\Catalog\Http\Controllers\StudioWorkController::class, 'galleryImage'])->whereNumber('id')->middleware('api');
Route::middleware(['set-locale', 'api'])->prefix('api/{lang}/v1/designer')->group(function () {
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:12,1,designer-login');
    Route::middleware(['auth:api', EnsureDesignerAccess::class])->group(function () {
        Route::get('terms', [DesignerAccountController::class, 'terms']);
        Route::post('terms', [DesignerAccountController::class, 'acceptTerms'])
            ->middleware('permission:'.DesignerAccess::TERMS)->name('designer.terms.accept');
        Route::get('profile', [DesignerProfileController::class, 'own']);
        Route::put('profile', [DesignerProfileController::class, 'updateOwn']);
        Route::get('templates/{model}/{index}', [DesignerProfileController::class, 'template'])->whereNumber(['model', 'index']);
        Route::get('sales', [DesignerProfileController::class, 'sales']);
        Route::get('dashboard', [DesignerProfileController::class, 'dashboard']);
        Route::prefix('works')->controller(\Modules\Catalog\Http\Controllers\StudioWorkController::class)->group(function () {
            Route::get('/', 'index');
            Route::get('options', 'options');
            Route::post('import/{project}', 'import')->whereUuid('project')->middleware('throttle:10,1,studio-import');
            Route::get('preview/{id}', 'preview')->whereNumber('id');
            Route::post('/', 'save');
            Route::get('{id}', 'show')->whereNumber('id');
            Route::put('{id}', 'save')->whereNumber('id');
            Route::post('{id}/{action}', 'action')->whereNumber('id')->whereIn('action', ['submit', 'withdraw', 'accept', 'copy', 'delete', 'publish', 'stop']);
        });
        Route::get('product-types', [DesignerProductTypeController::class, 'available']);
        Route::get('product-models', [DesignerProductController::class, 'choices']);
        Route::get('product-attributes', [DesignerProductController::class, 'attributeFields']);
        Route::prefix('products')->controller(DesignerProductController::class)->group(function () {
            Route::get('/', 'index');
            Route::post('/', 'save');
            Route::get('{product}', 'show')->whereNumber('product');
            Route::put('{product}', 'save')->whereNumber('product');
            Route::delete('{product}', 'destroy')->whereNumber('product');
            Route::post('{product}/submit', 'submit')->whereNumber('product');
            Route::put('{product}/taxonomies', 'updateTaxonomies')
                ->whereNumber('product')->middleware('throttle:30,1,studio-taxonomy');
        });
        Route::post('collections/{id}/{action}', [\Modules\Catalog\Http\Controllers\CollectionPanelController::class, 'action'])
            ->whereNumber('id')->whereIn('action', ['submit', 'withdraw'])->middleware('throttle:30,1,studio-taxonomy');
        Route::get('collection-limit', [\Modules\Catalog\Http\Controllers\CollectionPanelController::class, 'own']);
        foreach (['collections' => 'collection', 'tags' => 'tag'] as $resource => $type) {
            Route::get($resource, [ManageTaxonomyController::class, 'index'])->defaults('type', $type);
            Route::get("$resource/products", [ManageTaxonomyController::class, 'choices'])->defaults('type', $type);
            Route::get("$resource/{id}", [ManageTaxonomyController::class, 'show'])->whereNumber('id')->defaults('type', $type);
            Route::middleware('throttle:30,1,studio-taxonomy')->group(function () use ($resource, $type) {
                Route::post($resource, [ManageTaxonomyController::class, 'save'])->defaults('type', $type);
                Route::put("$resource/{id}", [ManageTaxonomyController::class, 'save'])->whereNumber('id')->defaults('type', $type);
                Route::delete("$resource/{id}", [ManageTaxonomyController::class, 'destroy'])->whereNumber('id')->defaults('type', $type);
            });
        }
        Route::prefix('designs')->controller(DesignController::class)->group(function () {
            Route::get('/', 'index');
            Route::get('{design}', 'show')->whereNumber('design');
            Route::post('/', 'upload')->middleware('throttle:10,1,designer-upload');
            Route::post('{design}/versions', 'upload')->whereNumber('design')->middleware('throttle:10,1,designer-upload');
            Route::post('{design}/versions/{version}/submit', 'submit')->whereNumber(['design', 'version']);
            Route::get('{design}/versions/{version}/preview', 'preview')->whereNumber(['design', 'version']);
            Route::get('{design}/versions/{version}/download', 'download')->whereNumber(['design', 'version']);
        });
    });
});
