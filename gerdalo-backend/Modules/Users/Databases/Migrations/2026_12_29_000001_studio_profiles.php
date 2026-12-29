<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('designer_profile_views', function (Blueprint $table) {
            $table->unsignedBigInteger('designer_id');
            $table->date('day');
            $table->unsignedInteger('views')->default(0);
            $table->primary(['designer_id', 'day']);
        });
        Schema::create('designer_profile_reviews', function (Blueprint $table) {
            $table->unsignedBigInteger('id')->primary();
            $table->json('proposal');
            $table->string('status')->index();
            $table->timestamp('submitted_at');
            $table->unsignedBigInteger('reviewer_id')->nullable();
            $table->timestamp('opened_at')->nullable();
            $table->string('reason', 500)->nullable();
        });
    }
};
