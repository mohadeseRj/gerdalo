<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('blog_related', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('blog_id')->index();
            $table->unsignedBigInteger('related_blog_id')->index();

            $table->foreign('blog_id')->references('id')->on('blogs')->cascadeOnDelete();
            $table->foreign('related_blog_id')->references('id')->on('blogs')->cascadeOnDelete();
            $table->unique(['blog_id', 'related_blog_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('blog_related');
    }
};
