<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Users\Support\DesignerAccess;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('catalog_filter_configuration', function (Blueprint $table) {
            $table->unsignedTinyInteger('id')->primary();
            $table->unsignedInteger('version')->default(1);
            $table->json('filters');
        });

        DB::table('catalog_filter_configuration')->insert([
            'id' => 1,
            'filters' => json_encode([
                ['key' => 'type', 'source' => 'type', 'labels' => ['fa' => 'نوع محصول', 'en' => 'Product type'], 'sections' => ['products'], 'options' => []],
                ['key' => 'category_id', 'source' => 'category_id', 'labels' => ['fa' => 'دسته‌بندی', 'en' => 'Category'], 'sections' => ['products'], 'options' => []],
            ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
        ]);

        DesignerAccess::installPermissions(['catalog.filters.manage' => 'Manage catalog filter configuration'], 'Catalog');
    }

    public function down(): void
    {
        DB::table('permissions')->where('guard_name', PermissionCatalog::GUARD)->where('name', 'catalog.filters.manage')->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Schema::dropIfExists('catalog_filter_configuration');
    }
};
