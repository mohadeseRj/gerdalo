<?php

namespace Modules\Auth\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
use Modules\Auth\Models\Role;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Users\Models\User;

class EnsureLocalAdmin extends Command
{
    protected $signature = 'local:admin {--check : Only list local admin accounts} {--email=local-admin@gerdalo.test : Email for a newly created local admin} {--password= : Optional password; omit to generate a random one}';
    protected $description = 'Inspect or create a development-only super admin (refuses every non-local environment)';

    public function handle(): int
    {
        if (! app()->environment('local')) {
            $this->error('Refusing: local:admin is available only when APP_ENV=local.');
            return self::FAILURE;
        }

        $admins = User::query()->admins()->with('roles')->orderBy('id')->get();
        if ($this->option('check')) {
            if ($admins->isEmpty()) {
                $this->warn('No admin user exists in the local database.');
                return self::SUCCESS;
            }
            $this->table(['ID','Email','Active','Verified','Roles'], $admins->map(fn (User $user) => [
                $user->id, $user->email, $user->is_active ? 'yes' : 'no', $user->hasVerifiedEmail() ? 'yes' : 'no', $user->roles->pluck('name')->join(', '),
            ])->all());
            return self::SUCCESS;
        }

        if ($admins->isNotEmpty()) {
            $this->warn('An admin already exists. No account or password was changed. Run with --check to inspect it.');
            return self::SUCCESS;
        }

        $email = strtolower(trim((string) $this->option('email')));
        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $this->error('The --email value is invalid.');
            return self::INVALID;
        }
        $provided = (string) $this->option('password');
        if ($provided !== '' && strlen($provided) < 12) {
            $this->error('The optional password must contain at least 12 characters.');
            return self::INVALID;
        }
        $password = $provided !== '' ? $provided : Str::password(24, true, true, false, false);

        $this->call('db:seed', ['--class' => RolesAndPermissionsSeeder::class, '--force' => true]);
        $admin = User::create([
            'first_name' => 'Local', 'last_name' => 'Admin', 'email' => $email,
            'password' => Hash::make($password), 'type' => User::TYPE_ADMIN,
            'user_type' => User::USER_TYPE_ADMIN, 'user_level_id' => null,
            'is_active' => true, 'role_ids' => [],
        ]);
        $admin->forceFill(['email_verified_at' => now()])->save();
        $admin->assignRole(Role::findByName(PermissionCatalog::SUPER_ADMIN_ROLE, PermissionCatalog::GUARD));

        $this->newLine();
        $this->info('Local super admin created. These credentials are shown once:');
        $this->line('Email: '.$email);
        $this->line('Password: '.$password);
        $this->warn('The plaintext password was not written to a file or source control.');
        return self::SUCCESS;
    }
}
