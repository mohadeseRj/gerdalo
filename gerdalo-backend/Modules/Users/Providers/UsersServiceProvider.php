<?php

namespace Modules\Users\Providers;

use App\Models\ContentTranslation;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use Modules\Catalog\Models\Product;
use Modules\Media\Models\Media;
use Modules\Users\Models\User;
use Modules\Users\Services\DesignerDirectory;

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
        if ($this->app->environment('local', 'testing') && config('services.notice_preview')) {
            foreach (['bale', 'sms'] as $channel) {
                $this->app->bind("notice.channel.$channel", fn () => new \Modules\Users\Notifications\LocalNoticeChannel($channel));
            }
        }

        Event::listen(\Modules\Catalog\Events\DesignerProductReviewChanged::class, function ($event) {
            if ($event->after === 'pending_review') {
                \Modules\Users\Notifications\NoticePublisher::admins('admin_review');
                return;
            }
            $owner = Product::find($event->productId)?->designer;
            if ($owner) \Modules\Users\Notifications\NoticePublisher::review($owner, 'product_review', $event->after);
        });

        // Load routes
        $this->loadRoutesFrom(__DIR__ . '/../Routes/Users_routes.php');
        $this->loadRoutesFrom(__DIR__ . '/../Routes/Money_routes.php');

        // Load migrations
        $this->loadMigrationsFrom(__DIR__ . '/../Databases/Migrations');

        foreach ([Product::class, Media::class] as $model) {
            Event::listen(["eloquent.saved: $model", "eloquent.deleted: $model"], DesignerDirectory::invalidate(...));
        }
        Event::listen(['eloquent.saved: '.ContentTranslation::class, 'eloquent.deleted: '.ContentTranslation::class],
            function (ContentTranslation $translation) {
                if ($translation->designer_id !== null || $translation->product_id !== null) {
                    DesignerDirectory::invalidate();
                }
            });
        Event::listen('eloquent.saved: '.User::class, function (User $user) {
            if ($user->wasChanged(['type', 'avatar_id', 'designer_status', 'is_active', 'created_at', 'deleted_at', 'artist_specialties', 'guide_consent'])) {
                DesignerDirectory::invalidate();
            }
        });
        Event::listen('eloquent.deleted: '.User::class, function (User $user) {
            if ($user->isDesigner()) {
                DesignerDirectory::invalidate();
            }
        });

        // Note: Config file is optional. Uncomment if you need module-specific config:
        // $this->mergeConfigFrom(__DIR__ . '/../Config/Users.php', 'Users');
    }
}
