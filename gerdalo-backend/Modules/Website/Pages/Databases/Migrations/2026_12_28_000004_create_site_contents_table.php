<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Website\Pages\Services\SiteContent;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('site_contents', function (Blueprint $table) {
            $table->string('key', 20)->primary();
            $table->json('draft');
            $table->json('published');
            $table->unsignedInteger('version')->default(1);
            $table->timestamp('published_at')->nullable();
        });
        foreach (SiteContent::KEYS as $key) {
            $content = json_encode(SiteContent::defaults($key), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
            DB::table('site_contents')->insert(['key' => $key, 'draft' => $content, 'published' => $content, 'published_at' => now()]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('site_contents');
    }
};
