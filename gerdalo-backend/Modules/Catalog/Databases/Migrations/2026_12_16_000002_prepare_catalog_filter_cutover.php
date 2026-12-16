<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('catalog_filter_revisions', function (Blueprint $table) {
            $table->timestamp('activated_at')->nullable();
        });
        Schema::table('catalog_filters', function (Blueprint $table) {
            $table->boolean('legacy_managed')->default(false);
        });
        DB::table('catalog_filter_revisions')->insertOrIgnore(['id' => 1, 'version' => 0]);
    }

    public function down(): void
    {
        if (DB::table('catalog_filter_revisions')->whereNotNull('activated_at')->exists()) {
            throw new RuntimeException('An active catalog filter cutover requires a database backup to roll back.');
        }
        DB::table('catalog_filter_revisions')->where('id', 1)->whereNull('legacy_checksum')->delete();

        Schema::table('catalog_filters', fn (Blueprint $table) => $table->dropColumn('legacy_managed'));
        Schema::table('catalog_filter_revisions', fn (Blueprint $table) => $table->dropColumn('activated_at'));
    }
};
