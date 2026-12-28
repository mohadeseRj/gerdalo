<?php

namespace Modules\Users\Support;

use Modules\Auth\Models\Permission;
use Modules\Auth\Models\Role;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Users\Models\User;
use Modules\Users\Policies\DesignerPanelPolicy;
use Spatie\Permission\PermissionRegistrar;

final class DesignerAccess
{
    public const PENDING = 'pending_review';
    public const APPROVED = 'approved';
    public const REJECTED = 'rejected';
    public const DISABLED = 'disabled';
    public const REPAIR = 'needs_correction';
    public const BLOCKED = 'blocked';
    public const STATUSES = [self::PENDING, self::APPROVED, self::REJECTED, self::DISABLED, self::REPAIR, self::BLOCKED];

    public const PANEL = 'designer.panel.access';
    public const TERMS = 'designer.terms.accept';

    public static function allowsPanel(User $user): bool
    {
        return DesignerPanelPolicy::access($user);
    }

    public static function permissions(): array
    {
        return [
            self::PANEL => 'Access designer panel',
            self::TERMS => 'Accept designer terms',
            'designers.view' => 'View designers',
            'designers.approve' => 'Approve designers',
            'designers.reject' => 'Reject designers',
            'designers.disable' => 'Disable designers',
            'designers.enable' => 'Enable designers',
        ];
    }

    public static function profilePermissions(): array
    {
        return [
            'designers.profile.update' => 'Edit designer profiles',
            'designers.profile.publish' => 'Publish designer profiles',
        ];
    }

    public static function designPermissions(): array
    {
        return [
            'designers.designs.view' => 'View designer files',
            'designers.types.manage' => 'Manage designer product type settings',
        ];
    }

    public static function productReviewPermissions(): array
    {
        return [
            'designers.products.view' => 'View designer product reviews',
            'designers.products.approve' => 'Approve designer products',
            'designers.products.reject' => 'Reject designer products',
            'designers.products.reopen' => 'Reopen designer product reviews',
        ];
    }

    public static function designReviewPermissions(): array
    {
        return [
            'designers.designs.approve' => 'Approve designer files',
            'designers.designs.reject' => 'Reject designer files',
        ];
    }

    public static function installRole(): void
    {
        $role = Role::query()->updateOrCreate(
            ['name' => User::TYPE_DESIGNER, 'guard_name' => PermissionCatalog::GUARD],
            ['display_name' => 'Designer', 'description' => 'Designer studio permissions'],
        );
        $role->syncPermissions([self::PANEL, self::TERMS]);
    }

    public static function installPermissions(array $permissions, string $group = 'Designers'): void
    {
        $guard = PermissionCatalog::GUARD;
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $admin = Role::query()->where('name', PermissionCatalog::SUPER_ADMIN_ROLE)->where('guard_name', $guard)->first();
        foreach ($permissions as $name => $label) {
            $permission = Permission::query()->updateOrCreate(
                ['name' => $name, 'guard_name' => $guard],
                ['display_name' => $label, 'group' => $group, 'description' => $label],
            );
            $admin?->givePermissionTo($permission);
        }
    }
}
