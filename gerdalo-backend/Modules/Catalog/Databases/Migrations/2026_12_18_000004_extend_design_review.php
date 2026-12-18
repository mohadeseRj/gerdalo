<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('design_versions', function (Blueprint $table) {
            $table->enum('review_status', ['approved', 'rejected', 'draft', 'inactive'])->nullable()->change();
            $table->unsignedBigInteger('review_share_toman')->nullable();
        });
        Schema::create('design_version_models', function (Blueprint $table) {
            $table->foreignId('design_version_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_model_id')->constrained()->cascadeOnDelete();
            $table->primary(['design_version_id', 'product_model_id']);
            $table->index('product_model_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('design_version_models');
        DB::table('design_versions')->where('review_status', 'draft')->update(['review_status' => null]);
        DB::table('design_versions')->where('review_status', 'inactive')->update(['review_status' => 'approved']);
        Schema::table('design_versions', function (Blueprint $table) {
            $table->dropColumn('review_share_toman');
            $table->enum('review_status', ['approved', 'rejected'])->nullable()->change();
        });
    }
};
