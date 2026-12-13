<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('catalog_categories', function (Blueprint $table) {
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedInteger('position')->default(0)->index();
        });
        Schema::table('content_translations', function (Blueprint $table) {
            $table->text('print_description')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('content_translations', function (Blueprint $table) {
            $table->dropColumn('print_description');
        });
        Schema::table('catalog_categories', fn (Blueprint $table) => $table->dropColumn(['is_active', 'position']));
    }
};
