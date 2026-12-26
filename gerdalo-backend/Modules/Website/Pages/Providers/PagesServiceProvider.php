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
        $models = [
            \Modules\Catalog\Models\Product::class,
            \Modules\Catalog\Models\Variant::class,
            \Modules\Catalog\Models\ProductModel::class,
            \Modules\Catalog\Models\Category::class,
            \App\Models\ContentTranslation::class,
            \Modules\Website\Blog\Models\Blog::class,
            \Modules\Catalog\Models\ProductImage::class,
            \Modules\Media\Models\Media::class,
            \Modules\Users\Models\User::class,
        ];
        foreach ($models as $model) {
            \Illuminate\Support\Facades\Event::listen(["eloquent.saved: $model", "eloquent.deleted: $model"], function () {
                \Illuminate\Support\Facades\DB::afterCommit(fn () => \Illuminate\Support\Facades\Cache::forever(
                    'homepage:generation', (string) \Illuminate\Support\Str::uuid()
                ));
            });
        }
        $this->loadRoutesFrom(__DIR__ . '/../Routes/Pages_routes.php');
    }
}
