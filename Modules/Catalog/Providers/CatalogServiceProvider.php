<?php

namespace Modules\Catalog\Providers;

use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Facades\Route;
use Modules\Catalog\Http\Controllers\ProductIndexController;

class CatalogServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/../Databases/Migrations');
        Route::middleware('api')->get('/api/v1/products', ProductIndexController::class);
        Route::middleware('api')->get('/api/v1/categories', [\Modules\Catalog\Http\Controllers\CategoryController::class, 'index']);
        Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin', 'permission:catalog.categories.create'])
            ->post('/api/v1/categories', [\Modules\Catalog\Http\Controllers\CategoryController::class, 'store']);
    }
}
