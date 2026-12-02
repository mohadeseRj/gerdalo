<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Modules\Users\Support\DesignerAccess;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('designer_product_types', function (Blueprint $table) {
            $table->string('product_type')->primary();
            $table->unsignedInteger('min_width');
            $table->unsignedInteger('min_height');
            $table->unsignedInteger('max_pixels');
            $table->unsignedInteger('max_bytes');
            $table->unsignedBigInteger('share_min_toman');
            $table->unsignedBigInteger('share_max_toman');
            $table->unsignedInteger('version')->default(1);
        });
        Schema::create('designs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('designer_id')->constrained('users')->restrictOnDelete();
            $table->string('product_type');
            $table->foreign('product_type')->references('product_type')->on('designer_product_types')->restrictOnDelete();
            $table->timestamps();
        });
        Schema::create('design_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('design_id')->constrained()->restrictOnDelete();
            $table->unsignedInteger('version');
            $table->string('original_name');
            $table->string('mime_type', 30);
            $table->unsignedInteger('width');
            $table->unsignedInteger('height');
            $table->unsignedInteger('size_bytes');
            $table->string('sha256', 64);
            $table->string('original_path')->unique();
            $table->string('preview_path')->unique();
            $table->timestamp('created_at');
            $table->unique(['design_id', 'version']);
        });
        DesignerAccess::installPermissions(DesignerAccess::designPermissions());
    }

    public function down(): void
    {
        Schema::dropIfExists('design_versions');
        Schema::dropIfExists('designs');
        Schema::dropIfExists('designer_product_types');
    }
};
