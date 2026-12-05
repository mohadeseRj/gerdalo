<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('seo_overrides', function (Blueprint $table) {
            $table->string('og_title')->nullable();
            $table->string('og_description', 500)->nullable();
            $table->string('og_image', 500)->nullable();
            $table->string('og_url', 500)->nullable();
            $table->string('og_type', 20)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('seo_overrides', function (Blueprint $table) {
            $table->dropColumn(['og_title', 'og_description', 'og_image', 'og_url', 'og_type']);
        });
    }
};
