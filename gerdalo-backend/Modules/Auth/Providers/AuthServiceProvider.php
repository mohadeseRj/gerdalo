<?php

namespace Modules\Auth\Providers;

use App\Services\MarketplaceSettings;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Contracts\Auth\Access\Gate;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Cache\RateLimiter;
use Illuminate\Support\Facades\Log;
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
        $demoCode = config('services.sms_demo_code');
        if ($demoCode !== null && $demoCode !== '') {
            if (!is_string($demoCode) || !preg_match('/\A[0-9]{6}\z/', $demoCode)) {
                throw new \InvalidArgumentException('SMS_DEMO_CODE must contain exactly six digits.');
            }
            Log::warning('SMS demo mode active: a fixed login code is enabled and login SMS delivery is disabled.');
        }

        $this->callAfterResolving(RateLimiter::class, static function (RateLimiter $limiter) {
            foreach (['send', 'verify'] as $action) {
                $limiter->for("otp-$action", static function ($request) use ($action) {
                    $limit = MarketplaceSettings::read()['values']["otp_{$action}_ip"];
                    return Limit::perMinute($limit)->by($request->ip());
                });
            }
        });

        $this->callAfterResolving(Gate::class, function (Gate $gate) {
            $gate->before(function ($user, $ability) {
                if (!$user instanceof \Modules\Users\Models\User || !$user->isAdmin() || str_starts_with($ability, 'panel.')) {
                    return null;
                }
                if (!str_starts_with($ability, 'catalog.') && !str_starts_with($ability, 'designers.')
                    && !str_starts_with($ability, 'access.') && !str_starts_with($ability, 'blog.')
                    && !in_array(explode('.', $ability)[0], ['pages', 'seo', 'contact', 'marketplace', 'settings', 'logs'], true)) {
                    return null;
                }
                $permissions = $user->getAllPermissions()->pluck('name')->all();
                if (in_array($ability, \Modules\Auth\Support\PanelPermissions::effective($permissions), true)) {
                    return true;
                }
                return null;
            });
        });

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
                \Modules\Auth\Commands\PanelAdmin::class,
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
