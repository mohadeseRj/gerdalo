<?php

namespace Modules\Auth\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Modules\Auth\Models\Role;
use Modules\Auth\Support\PanelMobile;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;

final class PanelAdmin extends Command
{
    protected $signature = 'panel:admin {--check} {--local} {--set-mobile= : Existing super admin ID}';
    protected $description = 'Check admin mobiles, provision a super admin or register an existing super admin mobile';

    public function handle(): int
    {
        if ($this->option('check')) {
            $invalid = User::admins()->get()->reject(fn ($user) => PanelMobile::allowed($user)
                && PanelMobile::matches(PanelMobile::normalize($user->phone))->count() === 1);
            $this->line('Invalid or missing mobile, admin IDs: '.$invalid->pluck('id')->join(', '));
            return self::SUCCESS;
        }
        $local = $this->option('local');
        if (!$local && !$this->input->isInteractive()) {
            $this->error('Interactive terminal required.');
            return self::INVALID;
        }
        $id = $this->option('set-mobile');
        if ($local && ($id || !PanelMobile::localEnabled())) {
            return self::FAILURE;
        }
        $phone = $local ? PanelMobile::LOCAL : PanelMobile::normalize($this->ask('Mobile'));
        if (!$phone || (!$local && $phone === PanelMobile::LOCAL)) {
            $this->error('Invalid or reserved mobile.');
            return self::INVALID;
        }
        $name = $local ? 'مدیر آزمایشی' : ($id ? '' : trim((string) $this->ask('Full name')));
        if (!$id && ($name === '' || mb_strlen($name) > 100)) {
            return self::INVALID;
        }
        $password = $local ? config('services.local_panel_password') : ($id ? null : $this->secret('Password'));
        if (!$id && (strlen((string) $password) < 12 || strlen($password) > 72
            || (!$local && $password !== $this->secret('Confirm password')))) {
            $this->error('Use 12 to 72 bytes and matching passwords.');
            return self::INVALID;
        }

        return DB::transaction(function () use ($id, $local, $phone, $name, $password) {
            $role = Role::where('name', PermissionCatalog::SUPER_ADMIN_ROLE)->where('guard_name', 'api')->lockForUpdate()->firstOrFail();
            $existing = PanelMobile::matches($phone)->lockForUpdate()->get();
            if ($id) {
                $user = User::admins()->lockForUpdate()->find($id);
                if (!$user || !$user->hasRole($role) || $user->email === PanelMobile::LOCAL_EMAIL
                    || $existing->contains(fn ($other) => $other->id !== $user->id)) {
                    return self::FAILURE;
                }
                $user->update(['phone' => $phone]);
                DB::table('panel_sessions')->where('user_id', $user->id)->delete();
                LogService::audit($user, 'website_admin', 'admin.mobile_registered', ['changes' => [
                    ['field' => 'phone', 'from' => '[redacted]', 'to' => '[redacted]'],
                ]], 'user', $user->id);
            } else {
                if ($existing->isNotEmpty()) {
                    $user = $existing->first();
                    if (!$local || $existing->count() !== 1 || $user->trashed() || !$user->isAdmin()
                        || $user->email !== PanelMobile::LOCAL_EMAIL || !$user->hasRole($role)) {
                        $this->error('Mobile already in use.');
                        return self::FAILURE;
                    }
                    $user->update(['password' => Hash::make($password)]);
                    DB::table('panel_sessions')->where('user_id', $user->id)->delete();
                } else {
                    $user = User::create([
                        'first_name' => $name, 'last_name' => '', 'phone' => $phone,
                        'email' => $local ? PanelMobile::LOCAL_EMAIL : null,
                        'password' => Hash::make($password), 'type' => User::TYPE_ADMIN,
                        'user_type' => User::USER_TYPE_ADMIN, 'is_active' => true,
                    ]);
                    $user->assignRole($role);
                }
                LogService::audit($user, 'website_admin', 'admin.provisioned', ['local' => $local], 'user', $user->id);
            }
            $this->info('Super admin ID: '.$user->id);
            return self::SUCCESS;
        });
    }
}
