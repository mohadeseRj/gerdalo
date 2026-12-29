<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('cancel_reason', 600)->nullable();
            // Kept from the buyer's cancellation, so a later change of the setting changes nothing.
            $table->unsignedBigInteger('cancel_fee')->nullable();
            // What goes back, what the team changed it for, and the proof that it was sent (F-391).
            $table->unsignedBigInteger('refund_toman')->nullable();
            $table->string('refund_note', 500)->nullable();
            $table->date('refunded_at')->nullable();
            $table->string('refund_reference', 100)->nullable();
            $table->timestamp('revision_asked_at')->nullable();
            // 0 none, 1 day three, 2 day six, 3 the team was told the time is over (F-310).
            $table->unsignedTinyInteger('revision_reminders')->default(0);
        });
        // Orders already waiting for a new design get their full time from today.
        DB::table('orders')->where('status', 'needs_revision')->update(['revision_asked_at' => now()]);
    }

    public function down(): void
    {
        Schema::table('orders', fn (Blueprint $table) => $table->dropColumn(['cancel_reason', 'cancel_fee', 'refund_toman',
            'refund_note', 'refunded_at', 'refund_reference', 'revision_asked_at', 'revision_reminders']));
    }
};
