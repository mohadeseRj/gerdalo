<?php

namespace Modules\Auth\Providers;

use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AuthServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Bind interfaces here (Repositories, Services, etc.)
        // Example:
        // $this->app->bind(
        //     \Modules\Auth\Repositories\UserRepository::class,
        //     \Modules\Auth\Repositories\EloquentUserRepository::class
        // );
    }

    public function boot(): void
    {
        // Routes
        $this->loadRoutesFrom(__DIR__.'/../Routes/Auth_routes.php');
        $this->loadRoutesFrom(__DIR__.'/../Routes/Rbac_routes.php');

        // Migrations (module-local)
        $this->loadMigrationsFrom(__DIR__.'/../Databases/Migrations');

        // Register commands
        if ($this->app->runningInConsole()) {
            $this->commands([
                \Modules\Auth\Commands\CleanupExpiredPasswordResets::class,
                \Modules\Auth\Commands\CleanupUnverifiedUsers::class,
                \Modules\Auth\Commands\EnsureLocalAdmin::class,
            ]);
        }

        VerifyEmail::createUrlUsing(function ($notifiable) {
            $lang = app()->getLocale() ?? config('app.locale', 'en');

            $backendSignedUrl = URL::temporarySignedRoute(
                'verification.verify',
                now()->addMinutes(60),
                [
                    'lang' => $lang,
                    'id' => $notifiable->getKey(),
                    'hash' => sha1($notifiable->getEmailForVerification()),
                ]
            );

            $frontendBase = rtrim((string) config('app.frontend_url'), '/');

            return $frontendBase.'/authentication/confirm-email?verify_url='.urlencode($backendSignedUrl);
        });
    }
}
