<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('shipping_methods', function (Blueprint $table) {
            $table->id();
            $table->string('kind', 8);
            $table->string('name_fa', 100);
            $table->string('name_en', 100);
            // Empty means every city.
            $table->json('cities')->nullable();
            $table->unsignedBigInteger('cost');
            $table->unsignedBigInteger('free_from')->nullable();
            // Working days after preparation; the courier only uses the first one.
            $table->unsignedSmallInteger('days_min');
            $table->unsignedSmallInteger('days_max');
            $table->json('weekdays')->nullable();
            $table->json('slots')->nullable();
            $table->boolean('is_active')->default(true);
            $table->unsignedBigInteger('version')->default(1);
            $table->timestamps();
        });
        // One taken place of a courier slot, held by one order (D-14).
        Schema::create('shipping_slot_bookings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('method_id')->constrained('shipping_methods')->restrictOnDelete();
            $table->foreignId('order_id')->unique()->constrained('orders')->cascadeOnDelete();
            $table->date('date');
            $table->string('slot', 11);
            $table->timestamps();
            $table->index(['method_id', 'date', 'slot']);
        });
        // What the buyer chose on the shipping page; it outlives the reservation (F-238).
        Schema::create('checkout_shipping', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained('users')->cascadeOnDelete();
            $table->unsignedBigInteger('address_id')->nullable();
            $table->unsignedBigInteger('method_id')->nullable();
            $table->date('date')->nullable();
            $table->string('slot', 11)->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('checkout_shipping');
        Schema::dropIfExists('shipping_slot_bookings');
        Schema::dropIfExists('shipping_methods');
    }
};
