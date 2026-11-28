<?php

namespace Modules\Website\WebsiteAdmin\Databases\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Modules\Auth\Models\Role;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Users\Models\User;

class DefaultWebsiteAdminSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local')) {
            $this->command?->info('Local admin skipped outside the local environment.');
            return;
        }

        $defaultPassword = env('LOCAL_ADMIN_PASSWORD');
        if (! is_string($defaultPassword) || strlen($defaultPassword) < 12) {
            $this->command?->warn('Local admin skipped: set LOCAL_ADMIN_PASSWORD (at least 12 characters) or run php artisan local:admin.');
            return;
        }

        $email = strtolower(trim((string) env('LOCAL_ADMIN_EMAIL', 'local-admin@gerdalo.test')));

        $admin = User::query()
            ->where('email', $email)
            ->first();

        if (! $admin) {
            $admin = User::create([
                'first_name' => 'The',
                'last_name' => 'Admin',
                'email' => $email,
                'password' => Hash::make($defaultPassword),
                'type' => User::TYPE_ADMIN,
                'user_type' => User::USER_TYPE_ADMIN,
                'user_level_id' => null,
                'is_active' => true,
                'role_ids' => [],
            ]);
            $admin->forceFill(['email_verified_at' => now()])->save();
            $this->command?->info('Local admin created: '.$email.'. Password was read from LOCAL_ADMIN_PASSWORD and is not printed.');
        } else {
            $this->command->info('Admin already exists: ' . $email);
        }

        $superAdmin = Role::findByName(PermissionCatalog::SUPER_ADMIN_ROLE, PermissionCatalog::GUARD);
        if (! $admin->hasRole($superAdmin)) {
            $admin->assignRole($superAdmin);
        }
    }
}
