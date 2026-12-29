<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Earlier public addresses of a designer page, so they can forward to the current one (F-442).
        Schema::create('designer_slug_history', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('locale', 10);
            $table->string('slug', 191);
            $table->timestamp('created_at')->nullable();
            $table->unique(['slug', 'user_id']);
        });
        // What the admin wrote over the automatic search and share texts (F-443).
        Schema::create('designer_seo', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('locale', 10);
            $table->string('title', 120)->nullable();
            $table->string('description', 320)->nullable();
            $table->string('image', 191)->nullable();
            $table->primary(['user_id', 'locale']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('designer_seo');
        Schema::dropIfExists('designer_slug_history');
    }
};
