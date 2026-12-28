<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('seller_requests', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained('users')->restrictOnDelete();
            $table->longText('payload');
            $table->unsignedSmallInteger('step')->default(1);
            $table->unsignedSmallInteger('completed')->default(0);
            $table->unsignedInteger('revision')->default(0);
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamp('submitted_at')->nullable()->index();
            $table->unsignedBigInteger('reviewer_id')->nullable();
            $table->timestamp('opened_at')->nullable();
            $table->unsignedBigInteger('decision_by')->nullable();
            $table->string('iban_key', 64)->nullable()->unique();
            $table->boolean('congratulated')->default(false);
            $table->timestamps();
        });
        Schema::create('seller_request_files', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $table->string('kind', 20);
            $table->string('mime', 40);
            $table->unsignedInteger('size');
            $table->timestamps();
        });
        Schema::create('seller_registration_debts', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained('users')->restrictOnDelete();
            $table->uuid('application_id')->nullable();
            $table->unsignedBigInteger('amount_toman');
            $table->unsignedBigInteger('remaining_toman');
            $table->timestamp('created_at');
        });
        Schema::create('seller_guide_versions', function (Blueprint $table) {
            $table->id();
            $table->json('content');
            $table->unsignedBigInteger('actor_id');
            $table->boolean('published')->default(false);
            $table->timestamps();
        });
        Schema::table('designer_terms_versions', fn (Blueprint $table) => $table->text('body_en')->nullable());
        Schema::table('users', function (Blueprint $table) {
            $table->string('artist_key', 64)->nullable()->unique();
            $table->boolean('guide_consent')->default(false);
            $table->json('artist_links')->nullable();
            $table->json('artist_specialties')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['artist_key']);
            $table->dropColumn(['artist_key', 'guide_consent', 'artist_links', 'artist_specialties']);
        });
        Schema::table('designer_terms_versions', fn (Blueprint $table) => $table->dropColumn('body_en'));
        Schema::dropIfExists('seller_guide_versions');
        Schema::dropIfExists('seller_registration_debts');
        Schema::dropIfExists('seller_request_files');
        Schema::dropIfExists('seller_requests');
    }
};
