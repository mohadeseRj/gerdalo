<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row per designer, locked by every change of that designer's money.
        Schema::create('designer_accounts', function (Blueprint $table) {
            $table->unsignedBigInteger('designer_id')->primary();
            $table->timestamp('created_at')->nullable();
        });
        // What a sale or a custom design job gives one designer (F-349); its amounts never change.
        Schema::create('designer_earnings', function (Blueprint $table) {
            $table->id();
            $table->string('source_key', 80)->unique();
            $table->unsignedBigInteger('designer_id')->index();
            $table->string('kind', 4);
            $table->unsignedBigInteger('order_id')->index();
            $table->unsignedBigInteger('order_line_id')->nullable();
            $table->unsignedBigInteger('job_id')->nullable();
            $table->unsignedBigInteger('assignment_id')->nullable();
            $table->unsignedBigInteger('studio_work_id')->nullable();
            $table->string('name', 255)->nullable();
            $table->json('product')->nullable();
            $table->unsignedInteger('quantity')->default(1);
            $table->unsignedBigInteger('share_toman');
            // The designer's part of the price the buyer saw (F-460).
            $table->unsignedBigInteger('shown_toman')->nullable();
            $table->unsignedSmallInteger('release_days')->default(0);
            // Oversight hold (D-09): why, how many days, and what the team decided.
            $table->json('flags')->nullable();
            $table->unsignedSmallInteger('flag_days')->default(0);
            $table->timestamp('held_at')->nullable();
            $table->timestamp('flag_cleared_at')->nullable();
            // Registration debt taken from this share while it is released.
            $table->unsignedBigInteger('debt_toman')->default(0);
            $table->unsignedSmallInteger('cycle')->default(0);
            $table->timestamp('released_at')->nullable();
            $table->timestamp('reversed_at')->nullable();
            $table->unsignedBigInteger('payout_id')->nullable()->index();
            $table->timestamp('created_at');
        });
        // Append only (F-408): every balance is the sum of these rows.
        Schema::create('designer_ledger', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('designer_id')->index();
            $table->string('type', 16);
            $table->unsignedBigInteger('earning_id')->nullable()->index();
            $table->unsignedBigInteger('payout_id')->nullable();
            foreach (['pending', 'available', 'settling', 'paid', 'debt', 'owed'] as $column) {
                $table->bigInteger($column)->default(0);
            }
            $table->string('entry_key', 80)->nullable()->unique();
            $table->string('reason', 500)->nullable();
            $table->unsignedBigInteger('actor_id')->nullable();
            $table->timestamp('created_at');
        });
        Schema::create('designer_payouts', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('designer_id')->index();
            // Set only while the request is open: one designer never has two open requests (F-352).
            $table->unsignedBigInteger('open_designer_id')->nullable()->unique();
            $table->unsignedBigInteger('amount_toman');
            $table->string('status', 12)->index();
            // The account it goes to, as approved when it was asked for.
            $table->text('bank');
            $table->string('reason', 500)->nullable();
            $table->date('transfer_date')->nullable();
            $table->string('tracking_code', 100)->nullable();
            $table->unsignedBigInteger('actor_id')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->timestamp('created_at');
        });
        // The approved bank account once it was changed; before that it is the one of the application.
        Schema::create('designer_bank_accounts', function (Blueprint $table) {
            $table->unsignedBigInteger('designer_id')->primary();
            $table->text('payload');
            $table->string('iban_key', 64)->unique();
            $table->timestamp('approved_at');
        });
        Schema::create('designer_bank_changes', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('designer_id')->index();
            $table->unsignedBigInteger('open_designer_id')->nullable()->unique();
            $table->text('payload');
            // What was approved when the change was asked for, shown next to the new one.
            $table->text('previous')->nullable();
            $table->string('iban_key', 64);
            $table->string('status', 10);
            $table->string('reason', 500)->nullable();
            $table->unsignedBigInteger('actor_id')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->timestamp('created_at');
        });
        // "Stop my activity" from the studio profile (F-370).
        Schema::create('designer_stop_requests', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('designer_id')->index();
            $table->unsignedBigInteger('open_designer_id')->nullable()->unique();
            $table->string('note', 1000)->nullable();
            $table->timestamp('handled_at')->nullable();
            $table->timestamp('created_at');
        });
        Schema::table('orders', fn (Blueprint $table) => $table->timestamp('earnings_synced_at')->nullable());
        // A copyright report keeps the pending income of one work until it is settled (F-364).
        Schema::table('studio_works', function (Blueprint $table) {
            $table->timestamp('income_held_at')->nullable();
            $table->string('income_hold_reason', 2000)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('studio_works', fn (Blueprint $table) => $table->dropColumn(['income_held_at', 'income_hold_reason']));
        Schema::table('orders', fn (Blueprint $table) => $table->dropColumn('earnings_synced_at'));
        foreach (['designer_stop_requests', 'designer_bank_changes', 'designer_bank_accounts', 'designer_payouts',
            'designer_ledger', 'designer_earnings', 'designer_accounts'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
