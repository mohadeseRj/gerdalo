<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('logs', function (Blueprint $table) {
            $table->id();
            $table->string('type', 32);
            $table->string('category', 32);
            $table->string('action', 64);
            $table->string('description', 255)->nullable();
            $table->unsignedBigInteger('actor_id')->nullable();
            $table->string('actor_type', 64)->nullable();
            $table->string('user_type', 32)->nullable();
            $table->string('subject_type', 128)->nullable();
            $table->unsignedBigInteger('subject_id')->nullable();
            $table->string('request_method', 10)->nullable();
            $table->string('request_path', 512)->nullable();
            $table->string('request_route_name', 128)->nullable();
            $table->string('ip', 45)->nullable();
            $table->string('user_agent', 512)->nullable();
            $table->string('status', 16)->nullable();
            $table->unsignedSmallInteger('http_status')->nullable();
            $table->json('meta')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index('created_at');
            $table->index('actor_id');
            $table->index('category');
            $table->index('action');
            $table->index(['subject_type', 'subject_id']);
            $table->index(['category', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('logs');
    }
};
