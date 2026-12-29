<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One piece of custom design: the pack of one product model in one order (F-354).
        Schema::create('design_jobs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('order_id');
            $table->string('pack_key', 40);
            $table->unsignedBigInteger('model_id');
            $table->string('state', 16)->default('coordination')->index();
            // What came out of the call with the buyer; never shown to a designer.
            $table->text('contact_result')->nullable();
            $table->text('brief')->nullable();
            $table->json('places');
            // Work already done was handed on: the fees are settled outside the site (F-356).
            $table->boolean('settled_outside')->default(false);
            $table->string('dropped_reason', 500)->nullable();
            $table->unsignedBigInteger('approved_version_id')->nullable();
            // Every change of the team or a new version moves it, so a stale page is refused.
            $table->unsignedBigInteger('revision')->default(1);
            $table->timestamps();
            $table->unique(['order_id', 'pack_key']);
        });
        Schema::create('design_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('design_jobs')->cascadeOnDelete();
            $table->unsignedBigInteger('designer_id')->index();
            // Empty when the fee is settled outside the site.
            $table->unsignedBigInteger('fee_toman')->nullable();
            $table->dateTime('deadline');
            $table->dateTime('answer_due');
            $table->string('status', 12)->index();
            $table->string('reason', 500)->nullable();
            $table->dateTime('accepted_at')->nullable();
            $table->dateTime('approved_at')->nullable();
            $table->dateTime('reminded_at')->nullable();
            $table->dateTime('ended_at')->nullable();
            $table->dateTime('created_at');
        });
        Schema::create('design_job_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('design_jobs')->cascadeOnDelete();
            $table->unsignedBigInteger('assignment_id');
            $table->unsignedInteger('number');
            $table->string('note', 1000)->nullable();
            $table->json('files');
            $table->string('comment', 1000)->nullable();
            // The two approvals of one version, recorded apart (F-289).
            $table->dateTime('client_ok_at')->nullable();
            $table->string('client_ok_by')->nullable();
            $table->dateTime('print_ok_at')->nullable();
            $table->string('print_ok_by')->nullable();
            $table->dateTime('created_at');
            $table->unique(['job_id', 'number']);
        });
        Schema::create('design_job_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('design_jobs')->cascadeOnDelete();
            $table->unsignedBigInteger('assignment_id');
            $table->string('question', 1000);
            $table->string('answer', 1000)->nullable();
            $table->string('answered_by')->nullable();
            $table->dateTime('created_at');
            $table->dateTime('answered_at')->nullable();
        });
        Schema::create('design_job_references', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_id')->constrained('design_jobs')->cascadeOnDelete();
            $table->string('path', 200);
            $table->string('mime', 40);
            $table->char('hash', 64)->index();
            $table->dateTime('created_at');
        });
        Schema::table('users', fn (Blueprint $table) => $table->boolean('accepts_custom_work')->default(false));
        // A private product ordered again is printed from this approved version (F-293).
        Schema::table('cart_lines', fn (Blueprint $table) => $table->unsignedBigInteger('design_version_id')->nullable());
        Schema::table('order_lines', fn (Blueprint $table) => $table->unsignedBigInteger('design_version_id')->nullable());
    }

    public function down(): void
    {
        Schema::table('order_lines', fn (Blueprint $table) => $table->dropColumn('design_version_id'));
        Schema::table('cart_lines', fn (Blueprint $table) => $table->dropColumn('design_version_id'));
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('accepts_custom_work'));
        foreach (['design_job_references', 'design_job_questions', 'design_job_versions', 'design_assignments', 'design_jobs'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
