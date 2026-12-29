<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Modules\Website\Pages\Services\SiteContent;

return new class extends Migration
{
    public function up(): void
    {
        $content = json_encode(SiteContent::defaults('designers'), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        // A fresh install already got the row from the table's own migration.
        DB::table('site_contents')->insertOrIgnore(['key' => 'designers', 'draft' => $content,
            'published' => $content, 'published_at' => now()]);
    }

    public function down(): void {}
};
