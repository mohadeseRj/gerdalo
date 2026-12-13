<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('blogs', function (Blueprint $table) {
            $table->string('locale', 2)->default('fa');
            $table->index(['locale', 'deleted_at', 'published_at', 'id']);
        });
    }

    public function down(): void
    {
        Schema::table('blogs', function (Blueprint $table) {
            $table->dropIndex(['locale', 'deleted_at', 'published_at', 'id']);
        });
        Schema::table('blogs', function (Blueprint $table) {
            $table->dropColumn('locale');
        });
    }
};
