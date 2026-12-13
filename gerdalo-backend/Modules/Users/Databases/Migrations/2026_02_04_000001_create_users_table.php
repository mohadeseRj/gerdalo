<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();

            // Human-readable identifier (A00001..A99999, B00001..Z99999), auto-generated
            $table->string('identifier', 6)->unique();

            // Basic Information
            $table->string('first_name', 100);
            $table->string('last_name', 100);

            // Contact Information (email optional for phone-first marketplace users)
            $table->string('email', 190)->nullable()->unique();
            $table->unsignedBigInteger('avatar_id')->nullable()->index();
            $table->string('phone', 50)->nullable()->unique();

            // Authentication
            $table->string('password');
            
            // Failed Login Tracking (Security)
            $table->unsignedTinyInteger('failed_login_attempts')->default(0);
            $table->timestamp('last_failed_login_at')->nullable();
            $table->timestamp('last_login_at')->nullable();
            $table->boolean('failed_login_notified')->default(false);

            // Additional Information
            $table->text('notes')->nullable();
            $table->text('about')->nullable();
            
            $table->string('position', 100)->nullable();
            
            // User level — default is level with name "0" (id 1 after seed)
            $table->unsignedBigInteger('user_level_id')->nullable()->default(1)->index();
            
            // Classification label (not the auth role)
            $table->enum('user_type', ['Basic User', 'Info User', 'Admin'])->default('Basic User');
            
            // Geo master data (regions / countries)
            $table->unsignedBigInteger('region_id')->nullable()->index();
            $table->unsignedBigInteger('country_id')->nullable()->index();

            // Auth role: customer | designer | admin
            $table->string('type', 30)->default('customer')->index();
            $table->boolean('is_active')->default(true)->index();
            $table->json('role_ids')->nullable();

            // Directory access is derived from user_level_id in code (see User::$directoryAccessUserLevelIds).

            $table->string('requested_counterparty_name', 255)->nullable();
            $table->unsignedBigInteger('requested_counterparty_id')->nullable()->index();

            // Email Verification
            $table->timestamp('email_verified_at')->nullable()->index();

            // Profile visibility (whether shown on public profile; default true = visible)
            $table->boolean('email_visible')->default(true);
            $table->boolean('phone_visible')->default(true);
            $table->boolean('counterparty_visible')->default(true);
            $table->boolean('region_country_visible')->default(true);

            // Remember Token
            $table->rememberToken();

            // Timestamps
            $table->timestamps();

            // Soft Deletes
            $table->softDeletes()->index();
            
            // Add indexes for better performance
            $table->index(['user_level_id', 'user_type']);
            $table->index(['region_id', 'country_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('users');
    }
};
