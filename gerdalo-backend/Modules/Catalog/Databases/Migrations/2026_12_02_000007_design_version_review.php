<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Modules\Users\Support\DesignerAccess;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('design_versions', function (Blueprint $table) {
            $table->enum('review_status', ['approved', 'rejected'])->nullable();
            $table->text('review_reason')->nullable();
        });
        DesignerAccess::installPermissions(DesignerAccess::designReviewPermissions());
    }

    public function down(): void
    {
        Schema::table('design_versions', fn (Blueprint $table) => $table->dropColumn(['review_status', 'review_reason']));
    }
};
