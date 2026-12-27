<?php

namespace Modules\Log\Providers;

use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Facades\Event;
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

        foreach ([\Modules\Catalog\Models\Product::class, \Modules\Catalog\Models\Variant::class] as $model) {
            Event::listen("eloquent.updated: $model", function ($item) {
                $user = auth('api')->user();
                if (!$user) {
                    return;
                }
                $fields = ['price_toman', 'base_price_toman', 'designer_share_toman', 'discount_percent', 'discount_starts_at', 'discount_ends_at'];
                $changes = app(\Modules\Log\Services\LogService::class)->buildChangesMeta(
                    $item->getRawOriginal(), array_intersect_key($item->getChanges(), array_flip($fields))
                );
                if ($changes) {
                    \Modules\Log\Services\LogService::audit($user, 'catalog', 'price.updated', ['changes' => $changes],
                        $item instanceof \Modules\Catalog\Models\Variant ? 'variant' : 'product', $item->id);
                }
            });
        }

        Event::listen('eloquent.updated: '.\Modules\Users\Models\User::class, function ($user) {
            $actor = auth('api')->user();
            if (!$actor) {
                return;
            }
            $changes = [];
            $fields = ['first_name', 'last_name', 'national_id', 'birth_date', 'gender', 'email', 'contact_email', 'phone', 'is_active'];
            foreach (array_intersect_key($user->getChanges(), array_flip($fields)) as $field => $value) {
                $old = $user->getRawOriginal($field);
                if ($field !== 'is_active') {
                    $old = $old === null ? null : '[redacted]';
                    $value = $value === null ? null : '[redacted]';
                }
                $changes[] = ['field' => $field, 'from' => $old, 'to' => $value];
            }
            if ($changes) {
                \Modules\Log\Services\LogService::audit($actor, 'user', 'profile.updated', ['changes' => $changes], 'user', $user->id);
            }
        });

        // Map subject_type string to model for LogEntry->subject() polymorphic relation
        Relation::enforceMorphMap([
            'product' => \Modules\Catalog\Models\Product::class,
            'variant' => \Modules\Catalog\Models\Variant::class,
            'role' => \Modules\Auth\Models\Role::class,
            'user' => \Modules\Users\Models\User::class,
            'blog' => \Modules\Website\Blog\Models\Blog::class,
            'blog_category' => \Modules\Website\Blog\Models\BlogCategory::class,
            'blog_tag' => \Modules\Website\Blog\Models\BlogTag::class,
            'blog_comment' => \Modules\Website\Blog\Models\BlogComment::class,
            'contact' => \Modules\Website\Contact\Models\Contact::class,
        ]);
    }
}
