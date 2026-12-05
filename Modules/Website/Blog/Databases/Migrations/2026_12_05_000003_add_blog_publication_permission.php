<?php

use Illuminate\Database\Migrations\Migration;
use Modules\Auth\Models\Permission;
use Modules\Auth\Models\Role;
use Modules\Auth\Support\PermissionCatalog;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration {
    public function up(): void
    {
        $definition = collect(PermissionCatalog::all())->firstWhere('name', 'blog.posts.publish');
        $permission = Permission::firstOrCreate(
            ['name' => $definition['name'], 'guard_name' => PermissionCatalog::GUARD],
            $definition,
        );
        Role::where('guard_name', PermissionCatalog::GUARD)
            ->whereIn('name', [PermissionCatalog::SUPER_ADMIN_ROLE, 'content-editor'])
            ->each(fn (Role $role) => $role->givePermissionTo($permission));
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        Permission::where('guard_name', PermissionCatalog::GUARD)->where('name', 'blog.posts.publish')->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
