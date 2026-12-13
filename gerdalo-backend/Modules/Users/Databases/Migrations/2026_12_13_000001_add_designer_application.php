<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->json('designer_application')->nullable();
        });

        // These legacy review states previously switched off the entire account.
        DB::table('users')->where('type', 'designer')
            ->whereIn('designer_status', ['pending_review', 'rejected', 'disabled'])
            ->update(['is_active' => true]);
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('designer_application'));
    }
};
