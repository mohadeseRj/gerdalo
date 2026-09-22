<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('seo_static_pages', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 100)->unique();
            $table->string('seo_title', 255)->nullable();
            $table->string('seo_description', 500)->nullable();
            $table->boolean('is_indexable')->default(true);
            $table->string('canonical_url', 500)->nullable();
            $table->boolean('include_sitename')->default(true);
            $table->timestamps();
        });

        Schema::create('seo_patterns', function (Blueprint $table) {
            $table->id();
            $table->string('type', 50)->unique();
            $table->string('seo_title_pattern', 255)->nullable();
            $table->string('seo_description_pattern', 500)->nullable();
            $table->boolean('is_indexable')->default(true);
            $table->string('canonical_url_pattern', 500)->nullable();
            $table->boolean('include_sitename')->default(true);
            $table->timestamps();
        });

        Schema::create('seo_overrides', function (Blueprint $table) {
            $table->id();
            $table->string('entity_type', 50);
            $table->unsignedBigInteger('entity_id');
            $table->string('seo_title', 255)->nullable();
            $table->string('seo_description', 500)->nullable();
            $table->boolean('is_indexable')->default(true);
            $table->string('canonical_url', 500)->nullable();
            $table->boolean('include_sitename')->default(true);
            $table->timestamps();

            $table->unique(['entity_type', 'entity_id']);
        });

        Schema::create('seo_settings', function (Blueprint $table) {
            $table->id();
            $table->string('sitename', 255)->nullable();
            $table->string('sitename_separator', 20)->nullable()->default('|');
            $table->string('sitename_position', 20)->default('end');
            $table->text('site_description')->nullable();
            $table->unsignedBigInteger('favicon_id')->nullable();
            $table->boolean('default_indexable')->default(true);
            $table->text('robots_txt')->nullable();
            $table->json('theme_colors')->nullable();
            $table->timestamps();
        });

        Schema::create('seo_redirects', function (Blueprint $table) {
            $table->id();
            $table->string('old_url', 500);
            $table->string('new_url', 500);
            $table->unsignedSmallInteger('code')->default(301);
            $table->timestamps();

            $table->index('old_url');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('seo_redirects');
        Schema::dropIfExists('seo_settings');
        Schema::dropIfExists('seo_overrides');
        Schema::dropIfExists('seo_patterns');
        Schema::dropIfExists('seo_static_pages');
    }
};
