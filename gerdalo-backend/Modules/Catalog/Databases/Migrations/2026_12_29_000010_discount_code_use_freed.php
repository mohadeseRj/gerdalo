<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A cancelled order gives its place back; the row stays as the history of the use.
        Schema::table('discount_code_uses', fn (Blueprint $table) => $table->timestamp('freed_at')->nullable());
    }

    public function down(): void
    {
        Schema::table('discount_code_uses', fn (Blueprint $table) => $table->dropColumn('freed_at'));
    }
};
