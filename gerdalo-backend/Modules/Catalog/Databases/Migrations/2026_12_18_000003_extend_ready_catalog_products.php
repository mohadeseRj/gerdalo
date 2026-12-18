<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->json('ready_configuration')->nullable();
            $table->timestamp('discount_starts_at')->nullable();
            $table->timestamp('discount_ends_at')->nullable();
        });
        Schema::table('catalog_variants', fn (Blueprint $table) => $table->string('color_key', 24)->nullable());
        Schema::table('product_images', function (Blueprint $table) {
            $table->boolean('ready_preview')->default(false);
            $table->foreignId('ready_source_media_id')->nullable()->constrained('media')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('product_images', function (Blueprint $table) {
            $table->dropConstrainedForeignId('ready_source_media_id');
            $table->dropColumn('ready_preview');
        });
        Schema::table('catalog_variants', fn (Blueprint $table) => $table->dropColumn('color_key'));
        Schema::table('products', fn (Blueprint $table) => $table->dropColumn(['ready_configuration', 'discount_starts_at', 'discount_ends_at']));
    }
};
