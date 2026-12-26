<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Auth\Models\Permission;
use Modules\Auth\Models\Role;
use Modules\Auth\Support\PermissionCatalog;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('logs', function (Blueprint $table) {
            $table->string('actor_name', 512)->nullable();
        });
        Schema::table('seo_redirects', function (Blueprint $table) {
            $table->boolean('is_active')->default(true);
        });
        Schema::create('marketplace_settings', function (Blueprint $table) {
            $table->unsignedTinyInteger('id')->primary();
            $table->json('values');
            $table->unsignedBigInteger('version')->default(1);
        });
        DB::table('marketplace_settings')->insert(['id' => 1, 'values' => '{}']);

        $role = Role::where('name', PermissionCatalog::SUPER_ADMIN_ROLE)->where('guard_name', 'api')->first();
        foreach (PermissionCatalog::all() as $item) {
            if (in_array($item['name'], ['settings.view', 'settings.update'], true)) {
                $permission = Permission::firstOrCreate(['name' => $item['name'], 'guard_name' => 'api'], $item);
                $role?->givePermissionTo($permission);
            }
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
