<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // "Report this page" keeps the artist name beside the message (D-17).
        Schema::table('contacts', fn (Blueprint $table) => $table->string('designer_name', 190)->nullable());
    }

    public function down(): void
    {
        Schema::table('contacts', fn (Blueprint $table) => $table->dropColumn('designer_name'));
    }
};
