<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->enum('status', [
                'pending_payment', 'paid', 'processing', 'preparing',
                'shipped', 'delivered', 'cancelled', 'refunded',
            ])->default('pending_payment');
            $table->unsignedBigInteger('total_toman');
            $table->timestamps();
            $table->index(['user_id', 'id']);
            $table->index(['user_id', 'status', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('orders');
    }
};
