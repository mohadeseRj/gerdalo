<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('seo_static_pages')
            ->where('slug', 'blog-parent')
            ->update([
                'include_sitename' => false,
                'updated_at' => now(),
            ]);
    }

    public function down(): void
    {
        DB::table('seo_static_pages')
            ->where('slug', 'blog-parent')
            ->update([
                'include_sitename' => true,
                'updated_at' => now(),
            ]);
    }
};
