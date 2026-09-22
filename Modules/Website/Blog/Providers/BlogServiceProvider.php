<?php

namespace Modules\Website\Blog\Providers;

use Illuminate\Support\ServiceProvider;
use Modules\Media\Services\ImageProcessingService;
use Modules\Website\Blog\Repositories\BlogCategoryRepo;
use Modules\Website\Blog\Repositories\BlogCommentRepo;
use Modules\Website\Blog\Repositories\BlogRepo;
use Modules\Website\Blog\Repositories\BlogTagRepo;
use Modules\Website\Blog\Repositories\FaqRepo;

class BlogServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(BlogRepo::class, function ($app) {
            return new BlogRepo(
                $app->make(ImageProcessingService::class),
                $app->make(\Modules\Log\Services\LogService::class)
            );
        });
        $this->app->bind(BlogCommentRepo::class);
        $this->app->bind(FaqRepo::class, function ($app) {
            return new FaqRepo(
                $app->make(\Modules\Log\Services\LogService::class)
            );
        });
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__ . '/../Databases/Migrations');
        $this->loadRoutesFrom(__DIR__ . '/../Routes/Blog_routes.php');
    }
}
