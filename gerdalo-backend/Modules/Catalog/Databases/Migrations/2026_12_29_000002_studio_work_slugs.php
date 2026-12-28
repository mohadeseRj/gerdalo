<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Modules\Catalog\Models\StudioWork;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('studio_works', function (Blueprint $table) {
            $table->string('slug', 200)->nullable()->unique()->after('name');
        });
        // Works approved before design pages existed get their address here.
        StudioWork::withTrashed()->whereNotNull('approved')->each(fn (StudioWork $work) => $work->save());
    }

    public function down(): void
    {
        Schema::table('studio_works', function (Blueprint $table) {
            $table->dropUnique(['slug']);
            $table->dropColumn('slug');
        });
    }
};
