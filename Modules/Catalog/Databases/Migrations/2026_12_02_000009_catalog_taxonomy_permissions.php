<?php

use Illuminate\Database\Migrations\Migration;
use Modules\Auth\Models\Permission;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Catalog\Http\Controllers\ManageTaxonomyController;
use Modules\Users\Support\DesignerAccess;

return new class extends Migration
{
    public function up(): void
    {
        DesignerAccess::installPermissions(ManageTaxonomyController::PERMISSIONS, 'Catalog');
    }

    public function down(): void
    {
        Permission::query()->where('guard_name', PermissionCatalog::GUARD)
            ->whereIn('name', array_keys(ManageTaxonomyController::PERMISSIONS))->delete();
    }
};
