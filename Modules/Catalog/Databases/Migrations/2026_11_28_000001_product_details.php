<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        Schema::table('products', function (Blueprint $t) {
            $t->text('description')->nullable();
            $t->string('status')->default('published');
            $t->boolean('is_visible')->default(true);
        });
        Schema::table('catalog_variants', function (Blueprint $t) {
            $t->string('color')->nullable(); $t->string('size')->nullable(); $t->string('model')->nullable();
        });
        Schema::create('product_images', function (Blueprint $t) {
            $t->id(); $t->foreignId('product_id')->constrained()->cascadeOnDelete();
            $t->string('url', 2048); $t->string('alt')->nullable(); $t->unsignedInteger('position')->default(0);
        });
        Schema::create('product_related', function (Blueprint $t) {
            $t->foreignId('product_id')->constrained()->cascadeOnDelete();
            $t->foreignId('related_product_id')->constrained('products')->cascadeOnDelete();
            $t->unsignedInteger('position')->default(0); $t->primary(['product_id', 'related_product_id']);
        });
    }
    public function down(): void {
        Schema::dropIfExists('product_related'); Schema::dropIfExists('product_images');
        Schema::table('catalog_variants', fn (Blueprint $t) => $t->dropColumn(['color','size','model']));
        Schema::table('products', fn (Blueprint $t) => $t->dropColumn(['description','status','is_visible']));
    }
};
