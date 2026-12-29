<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Sent along when the form is opened from an order (D-17).
        Schema::table('contacts', fn (Blueprint $table) => $table->unsignedBigInteger('order_number')->nullable());
    }

    public function down(): void
    {
        Schema::table('contacts', fn (Blueprint $table) => $table->dropColumn('order_number'));
    }
};
