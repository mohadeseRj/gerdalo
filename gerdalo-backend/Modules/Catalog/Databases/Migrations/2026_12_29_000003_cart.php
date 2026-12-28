<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A design moved into the cart leaves the drafts and is kept in "my designs" without a deadline.
        Schema::table('editor_projects', function (Blueprint $table) {
            $table->timestamp('expires_at')->nullable()->change();
            $table->timestamp('kept_at')->nullable();
            $table->string('design_key', 64)->nullable()->index();
        });
        Schema::create('cart_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->nullable()->constrained('users')->cascadeOnDelete();
            $table->string('guest_hash', 64)->nullable()->index();
            $table->foreignId('variant_id')->constrained('catalog_variants')->cascadeOnDelete();
            // Empty for a designed raw product.
            $table->unsignedBigInteger('product_id')->nullable();
            $table->uuid('project_id')->nullable()->index();
            $table->string('design_key', 64)->default('');
            // The confirmed layout and its print revision; later draft edits do not change the line.
            $table->json('design')->nullable();
            $table->unsignedInteger('print_revision')->nullable();
            $table->json('label');
            $table->unsignedInteger('quantity');
            $table->unsignedInteger('held')->default(0);
            $table->unsignedBigInteger('held_variant_id')->nullable();
            $table->unsignedBigInteger('seen_price');
            $table->boolean('price_changed')->default(false);
            $table->boolean('stock_reduced')->default(false);
            $table->dateTime('added_at');
            $table->dateTime('expires_at')->index();
            $table->dateTime('removed_at')->nullable();
            $table->string('removed_reason', 12)->nullable();
            $table->index(['user_id', 'removed_at']);
        });
        Schema::create('cart_reservations', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained('users')->cascadeOnDelete();
            $table->dateTime('expires_at')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cart_reservations');
        Schema::dropIfExists('cart_lines');
        Schema::table('editor_projects', function (Blueprint $table) {
            $table->dropIndex(['design_key']);
            $table->dropColumn(['kept_at', 'design_key']);
        });
    }
};
