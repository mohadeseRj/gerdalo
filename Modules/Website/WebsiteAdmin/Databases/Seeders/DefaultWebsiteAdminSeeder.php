<?php

namespace Modules\Website\WebsiteAdmin\Databases\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Modules\Users\Models\User;

class DefaultWebsiteAdminSeeder extends Seeder
{
    public function run(): void
    {
        $defaultPassword = env('DEFAULT_WEBMASTER_PASSWORD', '11223344');

        $email = 'admin@example.com';

        if (User::where('email', $email)->exists()) {
            $this->command->info('Website admin already exists: ' . $email);
            return;
        }

        User::create([
            'first_name' => 'The',
            'last_name' => 'Admin',
            'email' => $email,
            'password' => Hash::make($defaultPassword),
            'type' => User::TYPE_WEBSITE_EDITOR,
            'user_type' => User::USER_TYPE_WEBSITE_EDITOR,
            'user_level_id' => null,
            'is_active' => true,
            'role_ids' => [],
            'email_verified_at' => now(),
        ]);

        $this->command->info('Website admin created: ' . $email . ' / Password: ' . $defaultPassword);
    }
}
