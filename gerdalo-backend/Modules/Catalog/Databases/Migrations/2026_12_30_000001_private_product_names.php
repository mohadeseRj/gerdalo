<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The buyer's own name for a design made for them (F-316); empty shows the product name.
        Schema::table('design_jobs', fn (Blueprint $table) => $table->string('buyer_name', 100)->nullable());
    }

    public function down(): void
    {
        Schema::table('design_jobs', fn (Blueprint $table) => $table->dropColumn('buyer_name'));
    }
};
