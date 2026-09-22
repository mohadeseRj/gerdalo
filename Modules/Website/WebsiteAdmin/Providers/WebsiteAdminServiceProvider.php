<?php

namespace Modules\Website\WebsiteAdmin\Providers;

use Illuminate\Support\ServiceProvider;
use Modules\Media\Services\ImageProcessingService;
use Modules\Website\WebsiteAdmin\Repositories\WebsiteAdminRepo;

class WebsiteAdminServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(WebsiteAdminRepo::class, function ($app) {
            return new WebsiteAdminRepo(
                $app->make(ImageProcessingService::class),
                $app->make(\Modules\Log\Services\LogService::class)
            );
        });
    }

    public function boot(): void
    {
        $this->loadRoutesFrom(__DIR__ . '/../Routes/WebsiteAdmin_routes.php');
    }
}
