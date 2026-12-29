<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('catalog_reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            // "ready" is a ready product, "raw" a raw model.
            $table->string('subject_type', 8);
            $table->unsignedBigInteger('subject_id');
            // Name, color and size as bought.
            $table->json('label');
            // The newest version the buyer sent; the public one is kept apart below.
            $table->unsignedTinyInteger('rating');
            $table->text('body')->nullable();
            $table->json('images');
            // Pictures the reviewer keeps off the site; the files stay.
            $table->json('hidden')->nullable();
            $table->string('status', 10)->default('pending');
            $table->string('reason', 500)->nullable();
            $table->json('published')->nullable();
            $table->unsignedTinyInteger('published_rating')->nullable();
            $table->boolean('published_images')->default(false);
            $table->timestamp('published_at')->nullable();
            $table->dateTime('submitted_at');
            // Raised on every change, so a decision never applies to a text the reviewer did not see.
            $table->unsignedInteger('version')->default(1);
            $table->unsignedBigInteger('reviewer_id')->nullable();
            $table->timestamp('opened_at')->nullable();
            $table->unsignedBigInteger('decided_by')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'subject_type', 'subject_id'], 'catalog_reviews_one_each');
            $table->index(['subject_type', 'subject_id', 'published_rating'], 'catalog_reviews_subject');
            $table->index(['status', 'submitted_at']);
        });
        Schema::create('catalog_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('subject_type', 8);
            $table->unsignedBigInteger('subject_id');
            $table->string('body', 1000);
            $table->text('answer')->nullable();
            // pending, published or hidden.
            $table->string('status', 10)->default('pending');
            $table->string('reason', 500)->nullable();
            $table->timestamp('answered_at')->nullable();
            $table->unsignedBigInteger('decided_by')->nullable();
            $table->unsignedBigInteger('reviewer_id')->nullable();
            $table->timestamp('opened_at')->nullable();
            $table->timestamps();
            $table->index(['subject_type', 'subject_id', 'status'], 'catalog_questions_subject');
            $table->index(['status', 'created_at']);
        });
        // Units sold in the last 90 days, rebuilt once a day (F-097, F-117).
        Schema::create('catalog_sales', function (Blueprint $table) {
            $table->string('type', 8);
            $table->unsignedBigInteger('item_id');
            $table->unsignedBigInteger('units');
            $table->primary(['type', 'item_id']);
        });
        // Distinct paid orders that held both products (F-153).
        Schema::create('catalog_co_purchases', function (Blueprint $table) {
            $table->unsignedBigInteger('product_id');
            $table->unsignedBigInteger('related_product_id');
            $table->unsignedInteger('orders');
            $table->primary(['product_id', 'related_product_id']);
        });
    }

    public function down(): void
    {
        foreach (['catalog_co_purchases', 'catalog_sales', 'catalog_questions', 'catalog_reviews'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
