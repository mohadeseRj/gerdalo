<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('product_models', fn (Blueprint $t) => $t->string('product_type')->nullable()->index());
        Schema::table('products', function (Blueprint $t) {
            $t->foreignId('product_model_id')->nullable()->constrained('product_models')->restrictOnDelete();
            $t->string('title')->nullable();
            $t->string('main_image_url', 2048)->nullable();
            $t->unsignedTinyInteger('discount_percent')->default(0);
        });
    }
    public function down(): void
    {
        Schema::table('products', function (Blueprint $t) {
            $t->dropConstrainedForeignId('product_model_id');
            $t->dropColumn(['title', 'main_image_url', 'discount_percent']);
        });
        Schema::table('product_models', fn (Blueprint $t) => $t->dropColumn('product_type'));
    }
};
