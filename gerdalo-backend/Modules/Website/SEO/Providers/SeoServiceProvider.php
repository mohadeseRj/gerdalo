<?php

namespace Modules\Website\SEO\Providers;

use Illuminate\Support\ServiceProvider;
use Modules\Website\SEO\Repositories\SeoRepo;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Modules\Website\SEO\Models\SeoSetting;
use Modules\Website\SEO\Models\SeoRedirect;

class SeoServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(SeoRepo::class);
    }

    public function boot(): void
    {
        foreach ([SeoSetting::class => 'settings', SeoRedirect::class => 'redirects'] as $model => $key) {
            Event::listen(["eloquent.saved: $model", "eloquent.deleted: $model"], static function () use ($key) {
                DB::afterCommit(static fn () => Cache::forget("seo:public:$key"));
            });
        }
        $this->loadMigrationsFrom(__DIR__ . '/../Databases/Migrations');
        $this->loadRoutesFrom(__DIR__ . '/../Routes/SEO_routes.php');
    }
}
