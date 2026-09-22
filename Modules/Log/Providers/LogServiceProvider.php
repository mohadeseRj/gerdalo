<?php

namespace Modules\Log\Providers;

use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\ServiceProvider;

class LogServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(\Modules\Log\Services\LogService::class, \Modules\Log\Services\LogService::class);
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__ . '/../Databases/Migrations');
        $this->loadRoutesFrom(__DIR__ . '/../Routes/Log_routes.php');

        // Map subject_type string to model for LogEntry->subject() polymorphic relation
        Relation::enforceMorphMap([
            'user' => \Modules\Users\Models\User::class,
            'blog' => \Modules\Website\Blog\Models\Blog::class,
            'blog_category' => \Modules\Website\Blog\Models\BlogCategory::class,
            'blog_tag' => \Modules\Website\Blog\Models\BlogTag::class,
            'blog_comment' => \Modules\Website\Blog\Models\BlogComment::class,
            'contact' => \Modules\Website\Contact\Models\Contact::class,
        ]);
    }
}
