<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('product_models', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained('catalog_categories')->restrictOnDelete();
            $table->string('name');
            $table->string('slug')->unique();
            $table->timestamps();
        });
        Schema::create('catalog_variants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_model_id')->constrained('product_models')->restrictOnDelete();
            $table->string('sku')->unique();
            $table->unsignedBigInteger('price_toman');
            $table->unsignedInteger('stock');
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('version')->default(1);
            $table->timestamps();
        });
        if (\Illuminate\Support\Facades\DB::getDriverName() === 'sqlite') {
            foreach (['INSERT', 'UPDATE'] as $event) {
                \Illuminate\Support\Facades\DB::unprepared("CREATE TRIGGER variants_nonnegative_{$event} BEFORE {$event} ON catalog_variants WHEN NEW.stock < 0 OR NEW.price_toman < 0 BEGIN SELECT RAISE(ABORT, 'negative variant amount'); END");
            }
        } else {
            \Illuminate\Support\Facades\DB::statement('ALTER TABLE catalog_variants ADD CONSTRAINT variants_nonnegative CHECK (stock >= 0 AND price_toman >= 0)');
        }
        Schema::create('inventory_changes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('variant_id')->constrained('catalog_variants')->restrictOnDelete();
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->integer('before');
            $table->integer('after');
            $table->integer('delta');
            $table->string('reason', 500);
            $table->timestamps();
        });
    }
    public function down(): void
    {
        Schema::dropIfExists('inventory_changes');
        Schema::dropIfExists('catalog_variants');
        Schema::dropIfExists('product_models');
    }
};
