<?php

namespace Modules\Website\SEO\Providers;

use Illuminate\Support\ServiceProvider;
use Modules\Website\SEO\Repositories\SeoRepo;

class SeoServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(SeoRepo::class);
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__ . '/../Databases/Migrations');
        $this->loadRoutesFrom(__DIR__ . '/../Routes/SEO_routes.php');
    }
}
