<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('discount_codes', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique();
            $table->string('type', 8);
            // A percent, or a toman amount.
            $table->unsignedBigInteger('value');
            $table->dateTime('starts_at');
            $table->dateTime('ends_at');
            // Empty means no limit.
            $table->unsignedBigInteger('max_uses')->nullable();
            $table->unsignedBigInteger('max_amount')->nullable();
            // Empty means every category.
            $table->json('categories')->nullable();
            $table->json('parts');
            $table->boolean('is_active')->default(true);
            $table->unsignedBigInteger('version')->default(1);
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->timestamps();
        });
        // One place of a code, held by one order; it counts as used once the payment succeeds.
        Schema::create('discount_code_uses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('code_id')->constrained('discount_codes')->restrictOnDelete();
            $table->foreignId('order_id')->unique()->constrained('orders')->cascadeOnDelete();
            $table->unsignedBigInteger('amount_toman');
            $table->timestamp('consumed_at')->nullable();
            $table->timestamps();
        });
        Schema::table('checkout_shipping', function (Blueprint $table) {
            $table->unsignedBigInteger('discount_code_id')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('checkout_shipping', function (Blueprint $table) {
            $table->dropColumn('discount_code_id');
        });
        Schema::dropIfExists('discount_code_uses');
        Schema::dropIfExists('discount_codes');
    }
};
