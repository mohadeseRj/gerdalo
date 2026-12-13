<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('blogs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('photo_id')->nullable()->index();
            $table->string('title');
            $table->string('slug')->unique();
            $table->string('summary', 500)->nullable();
            $table->unsignedBigInteger('blog_category_id')->index();
            $table->timestamp('published_at')->nullable();
            $table->longText('body')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('photo_id')->references('id')->on('media')->nullOnDelete();
            $table->foreign('blog_category_id')->references('id')->on('blog_categories')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('blogs');
    }
};
