<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Kept on the code row, so whoever locks the code also reads what is already taken.
        Schema::table('discount_codes', function (Blueprint $table) {
            $table->unsignedBigInteger('taken_count')->default(0);
            $table->unsignedBigInteger('taken_amount')->default(0);
        });
        foreach (DB::table('discount_code_uses')->selectRaw('code_id, COUNT(*) AS places, SUM(amount_toman) AS amount')->groupBy('code_id')->get() as $row) {
            DB::table('discount_codes')->where('id', $row->code_id)
                ->update(['taken_count' => $row->places, 'taken_amount' => $row->amount]);
        }
    }

    public function down(): void
    {
        Schema::table('discount_codes', fn (Blueprint $table) => $table->dropColumn(['taken_count', 'taken_amount']));
    }
};
