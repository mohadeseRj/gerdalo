<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('product_models', function (Blueprint $table) {
            $table->enum('raw_status', ['draft', 'published', 'inactive'])->nullable();
            $table->unsignedInteger('raw_version')->default(1);
            $table->json('raw_settings')->nullable();
            $table->index(['raw_status', 'category_id', 'id']);
        });
        Schema::table('catalog_variants', function (Blueprint $table) {
            $table->string('raw_combination_key', 64)->nullable();
            $table->unique(['product_model_id', 'raw_combination_key'], 'variant_raw_combination_unique');
        });
        Schema::table('product_images', function (Blueprint $table) {
            $table->string('color_key', 24)->nullable();
            $table->index(['product_id', 'color_key']);
        });
        Schema::create('catalog_raw_model_translations', function (Blueprint $table) {
            $table->foreignId('product_model_id')->constrained()->cascadeOnDelete();
            $table->string('locale', 10);
            $table->foreign('locale')->references('code')->on('languages')->restrictOnDelete();
            $table->string('name', 180)->nullable();
            $table->text('description')->nullable();
            $table->text('print_description')->nullable();
            $table->string('seo_title', 180)->nullable();
            $table->string('seo_description', 320)->nullable();
            $table->primary(['product_model_id', 'locale']);
            $table->index(['locale', 'product_model_id']);
        });
        Schema::create('catalog_model_media', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_model_id')->constrained()->cascadeOnDelete();
            $table->foreignId('media_id')->constrained('media')->restrictOnDelete();
            $table->string('color_kind', 8)->default('color');
            $table->string('color_key', 24)->nullable();
            $table->enum('kind', ['photo', 'mockup']);
            $table->unsignedSmallInteger('position');
            $table->boolean('is_default')->default(false);
            $table->string('default_photo_slot', 24)->nullable()
                ->storedAs("CASE WHEN kind = 'photo' AND is_default = 1 THEN COALESCE(color_key, '') ELSE NULL END");
            $table->foreign(['color_kind', 'color_key'], 'catalog_model_media_color_fk')
                ->references(['kind', 'key'])->on('catalog_variant_options')->restrictOnDelete();
            $table->unique(['product_model_id', 'default_photo_slot'], 'catalog_model_media_default_photo_unique');
            $table->index(['product_model_id', 'kind', 'color_key', 'position'], 'catalog_model_media_order');
            $table->index('media_id');
        });
        Schema::create('catalog_model_print_areas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_model_id')->constrained()->cascadeOnDelete();
            $table->string('name', 100);
            $table->unsignedInteger('width_mm');
            $table->unsignedInteger('height_mm');
            $table->unsignedInteger('safe_margin_mm');
            $table->unsignedInteger('pixel_width');
            $table->unsignedInteger('pixel_height');
            $table->foreignId('guide_media_id')->nullable()->constrained('media')->restrictOnDelete();
            $table->unsignedSmallInteger('position');
            $table->index(['product_model_id', 'position']);
            $table->index('guide_media_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('catalog_model_print_areas');
        Schema::dropIfExists('catalog_model_media');
        Schema::dropIfExists('catalog_raw_model_translations');
        Schema::table('product_images', function (Blueprint $table) {
            // MariaDB leans on this index for the product foreign key, so give the key its own first.
            $table->index('product_id');
            $table->dropIndex(['product_id', 'color_key']);
            $table->dropColumn('color_key');
        });
        Schema::table('catalog_variants', function (Blueprint $table) {
            $table->index('product_model_id');
            $table->dropUnique('variant_raw_combination_unique');
            $table->dropColumn('raw_combination_key');
        });
        Schema::table('product_models', function (Blueprint $table) {
            $table->dropIndex(['raw_status', 'category_id', 'id']);
            $table->dropColumn(['raw_status', 'raw_version', 'raw_settings']);
        });
    }
};
