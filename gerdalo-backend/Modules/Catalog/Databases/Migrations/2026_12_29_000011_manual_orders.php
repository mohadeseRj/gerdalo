<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            // Written by the team for a phone or walk-in customer (F-380); paid through its own link.
            $table->boolean('manual')->default(false);
            $table->unsignedBigInteger('created_by')->nullable();
            $table->string('pay_token', 40)->nullable()->unique();
            // A manual order keeps its own goods reserved; a site order's goods are kept by the cart.
            $table->boolean('stock_held')->default(false);
            $table->index(['stock_held', 'reserved_until']);
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['stock_held', 'reserved_until']);
            $table->dropUnique(['pay_token']);
            $table->dropColumn(['manual', 'created_by', 'pay_token', 'stock_held']);
        });
    }
};
