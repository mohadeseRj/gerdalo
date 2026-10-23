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
        $defaultPassword = env('DEFAULT_ADMIN_PASSWORD', '11223344');

        $email = 'admin@example.com';
        $phone = '09127654321';

        $admin = User::query()
            ->where(function ($q) use ($email, $phone) {
                $q->where('email', $email)->orWhere('phone', $phone);
            })
            ->first();

        if (! $admin) {
            $admin = User::create([
                'first_name' => 'The',
                'last_name' => 'Admin',
                'email' => $email,
                'phone' => $phone,
                'password' => Hash::make($defaultPassword),
                'type' => User::TYPE_ADMIN,
                'user_type' => User::USER_TYPE_ADMIN,
                'user_level_id' => null,
                'is_active' => true,
                'role_ids' => [],
                'email_verified_at' => now(),
            ]);
            $this->command->info('Admin created: ' . $email . ' / ' . $phone . ' / Password: ' . $defaultPassword);
        } else {
            $this->command->info('Admin already exists: ' . $email);
        }

        $superAdmin = Role::findByName(PermissionCatalog::SUPER_ADMIN_ROLE, PermissionCatalog::GUARD);
        if (! $admin->hasRole($superAdmin)) {
            $admin->assignRole($superAdmin);
        }
    }
}
