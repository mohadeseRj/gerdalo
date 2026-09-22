<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('media', function (Blueprint $table) {
            $table->id();

            $table->foreignId('user_id')->nullable()->constrained('users')->onDelete('set null');

            $table->string('filename', 255);
            $table->string('original_filename', 255);
            $table->string('mime_type', 100);
            $table->unsignedBigInteger('size');
            $table->string('disk', 50)->default('public');
            $table->string('path', 500);
            $table->string('type', 50)->default('other')->index();
            $table->unsignedInteger('width')->nullable();
            $table->unsignedInteger('height')->nullable();
            $table->boolean('is_private')->default(false)->index();
            $table->json('metadata')->nullable();
            $table->string('alt_text', 500)->nullable();
            $table->text('description')->nullable();
            $table->timestamps();
            $table->softDeletes()->index();

            $table->index(['user_id', 'type']);
            $table->index(['user_id', 'is_private']);
            $table->index(['created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('media');
    }
};
