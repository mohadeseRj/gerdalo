<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('catalog_filters', function (Blueprint $table) {
            $table->id();
            $table->enum('scope', ['product', 'blog']);
            $table->string('key', 48);
            $table->enum('kind', ['multi_select', 'color', 'numeric_range', 'boolean']);
            $table->enum('source', ['manual', 'variant_color', 'variant_size', 'variant_model', 'availability', 'category_navigation', 'type_navigation']);
            $table->unsignedInteger('position');
            $table->string('unit_code', 24)->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->unique(['scope', 'key']);
            $table->index(['scope', 'position', 'id']);
        });

        Schema::create('catalog_filter_options', function (Blueprint $table) {
            $table->id();
            $table->foreignId('filter_id')->constrained('catalog_filters')->restrictOnDelete();
            $table->string('key', 48);
            $table->unsignedInteger('position');
            $table->string('swatch', 7)->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->unique(['filter_id', 'key']);
            $table->unique(['filter_id', 'id']);
            $table->index(['filter_id', 'position', 'id']);
        });

        $this->translations('catalog_filter_translations', 'filter_id', 'catalog_filters');
        $this->translations('catalog_filter_option_translations', 'option_id', 'catalog_filter_options');

        Schema::create('catalog_category_filters', function (Blueprint $table) {
            $table->foreignId('category_id')->constrained('catalog_categories')->restrictOnDelete();
            $table->foreignId('filter_id')->constrained('catalog_filters')->restrictOnDelete();
            $table->unsignedInteger('position');
            $table->primary(['category_id', 'filter_id']);
            $table->index(['category_id', 'position', 'filter_id']);
            $table->index(['filter_id', 'category_id']);
        });

        Schema::create('catalog_filter_sections', function (Blueprint $table) {
            $table->foreignId('filter_id')->constrained('catalog_filters')->restrictOnDelete();
            $table->enum('section', ['products', 'collections', 'designer_collections', 'designer_tags']);
            $table->unsignedInteger('position');
            $table->primary(['filter_id', 'section']);
            $table->index(['section', 'position', 'filter_id']);
        });

        Schema::create('catalog_filter_palette', function (Blueprint $table) {
            $table->foreignId('filter_id')->constrained('catalog_filters')->restrictOnDelete();
            $table->string('color_key', 24);
            $table->unsignedInteger('position');
            $table->primary(['filter_id', 'color_key']);
            $table->unique(['filter_id', 'position']);
        });

        Schema::create('catalog_product_filter_options', function (Blueprint $table) {
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->unsignedBigInteger('filter_id');
            $table->unsignedBigInteger('option_id');
            $table->unsignedInteger('position')->default(0);
            $table->primary(['product_id', 'filter_id', 'option_id']);
            $table->index(['filter_id', 'option_id', 'product_id'], 'product_filter_options_lookup');
            $table->foreign(['filter_id', 'option_id'], 'product_filter_options_filter_option_fk')
                ->references(['filter_id', 'id'])->on('catalog_filter_options')->restrictOnDelete();
        });

        Schema::create('catalog_product_filter_values', function (Blueprint $table) {
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('filter_id')->constrained('catalog_filters')->restrictOnDelete();
            $table->decimal('number_value', 18, 6)->nullable();
            $table->boolean('bool_value')->nullable();
            $table->primary(['product_id', 'filter_id']);
            $table->index(['filter_id', 'number_value', 'product_id'], 'product_filter_values_number_lookup');
            $table->index(['filter_id', 'bool_value', 'product_id'], 'product_filter_values_boolean_lookup');
        });

        Schema::create('catalog_filter_revisions', function (Blueprint $table) {
            $table->unsignedTinyInteger('id')->primary();
            $table->unsignedInteger('version');
            $table->char('legacy_checksum', 64)->nullable();
        });

        $condition = '(number_value IS NOT NULL AND bool_value IS NULL)'
            .' OR (number_value IS NULL AND bool_value IS NOT NULL AND bool_value IN (0, 1))';
        if (DB::getDriverName() === 'sqlite') {
            $condition = str_replace(['number_value', 'bool_value'], ['NEW.number_value', 'NEW.bool_value'], $condition);
            foreach (['INSERT', 'UPDATE'] as $event) {
                DB::unprepared("CREATE TRIGGER product_filter_scalar_$event BEFORE $event ON catalog_product_filter_values
                    WHEN NOT ($condition) BEGIN SELECT RAISE(ABORT, 'Invalid product filter scalar'); END");
            }
        } else {
            DB::statement("ALTER TABLE catalog_product_filter_values ADD CONSTRAINT product_filter_scalar CHECK ($condition)");
        }
    }

    private function translations(string $name, string $owner, string $parent): void
    {
        Schema::create($name, function (Blueprint $table) use ($owner, $parent) {
            $table->foreignId($owner)->constrained($parent)->cascadeOnDelete();
            $table->string('locale', 10);
            // Until cutover, the JSON record remains the source of these labels.
            $table->foreign('locale')->references('code')->on('languages')->cascadeOnDelete();
            $table->string('label', 80)->nullable();
            $table->primary([$owner, 'locale']);
            $table->index(['locale', $owner]);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('catalog_filter_revisions');
        Schema::dropIfExists('catalog_product_filter_values');
        Schema::dropIfExists('catalog_product_filter_options');
        Schema::dropIfExists('catalog_filter_palette');
        Schema::dropIfExists('catalog_filter_sections');
        Schema::dropIfExists('catalog_category_filters');
        Schema::dropIfExists('catalog_filter_option_translations');
        Schema::dropIfExists('catalog_filter_options');
        Schema::dropIfExists('catalog_filter_translations');
        Schema::dropIfExists('catalog_filters');
    }
};
