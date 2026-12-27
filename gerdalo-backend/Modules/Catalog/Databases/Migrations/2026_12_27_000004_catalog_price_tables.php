<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\PriceTables;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('product_models', function (Blueprint $table) {
            $table->unsignedInteger('price_revision')->default(0);
            $table->boolean('price_ready')->default(false);
        });
        Schema::table('products', function (Blueprint $table) {
            $table->unsignedSmallInteger('design_factor')->default(100);
        });
        Schema::create('catalog_price_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('model_id')->constrained('product_models')->restrictOnDelete();
            $table->unsignedInteger('revision');
            $table->json('rates');
            $table->string('editor');
            $table->timestamp('created_at');
            $table->unique(['model_id', 'revision']);
        });
        Schema::create('catalog_price_cards', function (Blueprint $table) {
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('variant_id')->constrained('catalog_variants')->cascadeOnDelete();
            $table->unsignedBigInteger('unit');
            $table->primary(['product_id', 'variant_id']);
        });
        Schema::create('catalog_factor_approvals', function (Blueprint $table) {
            $table->foreignId('product_id')->primary()->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('limit');
            $table->string('basis');
            $table->foreignId('approved_by')->constrained('users');
            $table->timestamp('created_at');
        });
        $prices = app(PriceTables::class);
        ProductModel::where('studio_generated', false)->with('variants')->chunkById(100,
            fn ($models) => $models->each(fn ($model) => $prices->initialize($model)));
    }

    public function down(): void
    {
        Schema::dropIfExists('catalog_factor_approvals');
        Schema::dropIfExists('catalog_price_cards');
        Schema::dropIfExists('catalog_price_versions');
        Schema::table('products', fn (Blueprint $table) => $table->dropColumn('design_factor'));
        Schema::table('product_models', fn (Blueprint $table) => $table->dropColumn(['price_revision', 'price_ready']));
    }
};
