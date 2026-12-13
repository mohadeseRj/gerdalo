<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('blog_comments')) {
            return;
        }

        Schema::table('blog_comments', function (Blueprint $table) {
            if (! Schema::hasColumn('blog_comments', 'parent_id')) {
                $table->unsignedBigInteger('parent_id')->nullable()->after('blog_id')->index();
                $table->foreign('parent_id')->references('id')->on('blog_comments')->nullOnDelete();
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('blog_comments') || ! Schema::hasColumn('blog_comments', 'parent_id')) {
            return;
        }

        Schema::table('blog_comments', function (Blueprint $table) {
            $table->dropForeign(['parent_id']);
            $table->dropColumn('parent_id');
        });
    }
};
