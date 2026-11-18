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
    }
}
