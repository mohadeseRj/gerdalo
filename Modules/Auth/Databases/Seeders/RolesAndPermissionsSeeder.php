<?php

namespace Modules\Auth\Databases\Seeders;

use Illuminate\Database\Seeder;
use Modules\Auth\Models\Permission;
use Modules\Auth\Models\Role;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Spatie\Permission\PermissionRegistrar;

class RolesAndPermissionsSeeder extends Seeder
{
    public function run(): void
    {
        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        $guard = PermissionCatalog::GUARD;

        foreach (PermissionCatalog::all() as $item) {
            Permission::query()->updateOrCreate(
                ['name' => $item['name'], 'guard_name' => $guard],
                [
                    'display_name' => $item['display_name'],
                    'group' => $item['group'],
                    'description' => $item['description'],
                ]
            );
        }

        $allPermissionNames = PermissionCatalog::names();

        Permission::query()
            ->where('guard_name', $guard)
            ->whereNotIn('name', $allPermissionNames)
            ->delete();

        $superAdmin = Role::query()->updateOrCreate(
            ['name' => PermissionCatalog::SUPER_ADMIN_ROLE, 'guard_name' => $guard],
            [
                'display_name' => 'Super Admin',
                'description' => 'Full access to every CMS area, including admins, roles, and permissions.',
            ]
        );
        $superAdmin->syncPermissions($allPermissionNames);
        DesignerAccess::installRole();

        $contentEditor = Role::query()->updateOrCreate(
            ['name' => 'content-editor', 'guard_name' => $guard],
            [
                'display_name' => 'Content Editor',
                'description' => 'Manage blog content, pages, and contact form submissions. No access to roles or admin accounts.',
            ]
        );
        $contentEditor->syncPermissions(PermissionCatalog::contentEditorPermissions());

        $seoManager = Role::query()->updateOrCreate(
            ['name' => 'seo-manager', 'guard_name' => $guard],
            [
                'display_name' => 'SEO Manager',
                'description' => 'Manage SEO data, global SEO settings, and URL redirects only.',
            ]
        );
        $seoManager->syncPermissions(PermissionCatalog::seoManagerPermissions());

        User::query()
            ->admins()
            ->each(function (User $admin) use ($superAdmin) {
                if (! $admin->hasRole($superAdmin)) {
                    $admin->assignRole($superAdmin);
                }
            });

        $this->command?->info('Roles and permissions seeded. Existing admins assigned Super Admin.');
    }
}
