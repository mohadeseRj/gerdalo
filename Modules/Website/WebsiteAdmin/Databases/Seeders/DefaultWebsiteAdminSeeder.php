<?php

namespace Modules\Website\WebsiteAdmin\Databases\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Modules\Users\Models\User;

class DefaultWebsiteAdminSeeder extends Seeder
{
    public function run(): void
    {
        $defaultPassword = env('DEFAULT_ADMIN_PASSWORD', '11223344');

        $email = 'admin@example.com';
        $phone = '09127654321';

        $exists = User::query()
            ->where(function ($q) use ($email, $phone) {
                $q->where('email', $email)->orWhere('phone', $phone);
            })
            ->exists();

        if ($exists) {
            $this->command->info('Admin already exists: ' . $email);
            return;
        }

        User::create([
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
    }
}
