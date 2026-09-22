<?php

namespace Modules\Media\Providers;

use Illuminate\Support\ServiceProvider;

class MediaServiceProvider extends ServiceProvider
{
    /**
     * Register services.
     */
    public function register(): void
    {
        // Register repositories
        $this->app->singleton(\Modules\Media\Repositories\MediaRepo::class);
        
        // Register services
        $this->app->singleton(\Modules\Media\Services\ImageProcessingService::class);
    }

    /**
     * Bootstrap services.
     */
    public function boot(): void
    {
        // Load routes
        $this->loadRoutesFrom(__DIR__ . '/../Routes/Media_routes.php');
        
        // Load migrations
        $this->loadMigrationsFrom(__DIR__ . '/../Databases/Migrations');
    }
}
