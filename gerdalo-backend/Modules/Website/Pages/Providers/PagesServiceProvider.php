<?php

namespace Modules\Website\Pages\Providers;

use Illuminate\Support\ServiceProvider;
use Modules\Media\Services\ImageProcessingService;
use Modules\Website\Pages\Repositories\PageRepo;

class PagesServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(PageRepo::class, function ($app) {
            return new PageRepo($app->make(ImageProcessingService::class));
        });
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__ . '/../Databases/Migrations');
        $this->loadRoutesFrom(__DIR__ . '/../Routes/Pages_routes.php');
    }
}
