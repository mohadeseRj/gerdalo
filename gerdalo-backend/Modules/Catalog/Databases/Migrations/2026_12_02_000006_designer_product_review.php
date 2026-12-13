<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Users\Support\DesignerAccess;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->foreignId('design_version_id')->nullable()->constrained()->restrictOnDelete();
            $table->enum('review_status', ['draft', 'pending_review', 'approved', 'rejected'])->nullable()->index();
            $table->text('review_reason')->nullable();
            $table->timestamp('review_submitted_at')->nullable()->index();
            $table->timestamp('reviewed_at')->nullable();
            $table->unsignedBigInteger('designer_share_toman')->nullable();
            $table->softDeletes();
        });
        Schema::table('product_models', fn (Blueprint $table) => $table->boolean('studio_generated')->default(false));
        if (DB::getDriverName() === 'sqlite') {
            // SQLite can add a nullable reference in place, keeping the existing inventory triggers.
            DB::statement('ALTER TABLE catalog_variants ADD COLUMN source_variant_id INTEGER REFERENCES catalog_variants(id) ON DELETE RESTRICT');
        } else {
            Schema::table('catalog_variants', fn (Blueprint $table) => $table->foreignId('source_variant_id')->nullable()->constrained('catalog_variants')->restrictOnDelete());
        }
        Schema::table('catalog_variants', function (Blueprint $table) {
            $table->boolean('selection_enabled')->default(true);
            $table->unique(['product_model_id', 'source_variant_id']);
        });
        Schema::create('designer_product_models', function (Blueprint $table) {
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_model_id')->constrained()->restrictOnDelete();
            $table->primary(['product_id', 'product_model_id']);
        });
        DesignerAccess::installPermissions(DesignerAccess::productReviewPermissions());
    }

    public function down(): void
    {
        Schema::dropIfExists('designer_product_models');
        Schema::table('catalog_variants', function (Blueprint $table) {
            $table->dropUnique(['product_model_id', 'source_variant_id']);
            $table->dropColumn('selection_enabled');
        });
        if (DB::getDriverName() === 'sqlite') {
            DB::statement('ALTER TABLE catalog_variants DROP COLUMN source_variant_id');
        } else {
            Schema::table('catalog_variants', fn (Blueprint $table) => $table->dropConstrainedForeignId('source_variant_id'));
        }
        Schema::table('product_models', fn (Blueprint $table) => $table->dropColumn('studio_generated'));
        Schema::table('products', function (Blueprint $table) {
            $table->dropConstrainedForeignId('design_version_id');
            $table->dropIndex(['review_status']);
            $table->dropIndex(['review_submitted_at']);
            $table->dropColumn(['review_status', 'review_reason', 'review_submitted_at', 'reviewed_at', 'designer_share_toman', 'deleted_at']);
        });
    }
};
