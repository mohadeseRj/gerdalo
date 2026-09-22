<?php

namespace Modules\Users\Providers;

use Illuminate\Support\ServiceProvider;

class UsersServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Bind interfaces here (Repositories, Services, etc.)
        // Example:
        // $this->app->bind(
        //     \Modules\Users\Repositories\UsersRepositoryInterface::class,
        //     \Modules\Users\Repositories\UsersRepo::class
        // );
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Load routes
        $this->loadRoutesFrom(__DIR__ . '/../Routes/Users_routes.php');

        // Load migrations
        $this->loadMigrationsFrom(__DIR__ . '/../Databases/Migrations');

        // Note: Config file is optional. Uncomment if you need module-specific config:
        // $this->mergeConfigFrom(__DIR__ . '/../Config/Users.php', 'Users');
    }
}
