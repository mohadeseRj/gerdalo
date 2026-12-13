<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('content_translations', function (Blueprint $table) {
            $table->enum('status', ['draft', 'published'])->default('draft');
            $table->timestamp('published_at')->nullable();
        });
        Schema::table('catalog_categories', fn (Blueprint $table) => $table->timestamp('published_at')->nullable());

        DB::table('content_translations')->update(['status' => 'published']);
    }

    public function down(): void
    {
        Schema::table('content_translations', function (Blueprint $table) {
            $table->dropColumn(['status', 'published_at']);
        });
        Schema::table('catalog_categories', fn (Blueprint $table) => $table->dropColumn('published_at'));
    }
};
