<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('catalog_collections', function (Blueprint $table) {
            // Set once a designer collection is first approved, or a Gerdalo collection first published.
            $table->timestamp('published_at')->nullable();
            $table->string('review_status', 20)->nullable()->index();
            // The name and cover of a published collection that still wait for approval (F-452).
            $table->json('proposal')->nullable();
            $table->string('review_note', 500)->nullable();
            $table->string('stop_reason', 500)->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->unsignedBigInteger('reviewer_id')->nullable();
            $table->timestamp('opened_at')->nullable();
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->json('seo')->nullable();
        });

        Schema::create('catalog_collection_views', function (Blueprint $table) {
            $table->foreignId('collection_id')->constrained('catalog_collections')->cascadeOnDelete();
            $table->date('day');
            $table->unsignedInteger('views')->default(0);
            $table->primary(['collection_id', 'day']);
        });

        // Collections that were public before review existed stay public.
        DB::table('catalog_collections')->whereIn('id', DB::table('content_translations')
            ->where('entity_type', 'collection')->where('status', 'published')->select('collection_id'))
            ->update(['published_at' => DB::raw('created_at')]);
    }

    public function down(): void
    {
        Schema::dropIfExists('catalog_collection_views');
        Schema::table('catalog_collections', function (Blueprint $table) {
            $table->dropIndex(['review_status']);
            $table->dropColumn(['published_at', 'review_status', 'proposal', 'review_note', 'stop_reason',
                'submitted_at', 'reviewer_id', 'opened_at', 'starts_at', 'ends_at', 'seo']);
        });
    }
};
