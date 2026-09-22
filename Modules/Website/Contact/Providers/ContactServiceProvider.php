<?php

namespace Modules\Website\Contact\Providers;

use Illuminate\Support\ServiceProvider;
use Modules\Website\Contact\Repositories\ContactRepo;

class ContactServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(ContactRepo::class, ContactRepo::class);
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__ . '/../Databases/Migrations');
        $this->loadRoutesFrom(__DIR__ . '/../Routes/Contact_routes.php');
    }
}
