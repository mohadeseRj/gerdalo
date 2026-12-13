<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Modules\Website\SEO\Databases\Seeders\SeoStaticPagesSeeder;

return new class extends Migration
{
    public function up(): void
    {
        $now = now();

        foreach (SeoStaticPagesSeeder::$defaults as $slug => $content) {
            $isIndexable = ! in_array($slug, SeoStaticPagesSeeder::$nonIndexableSlugs, true);

            DB::table('seo_static_pages')->insertOrIgnore([
                'slug' => $slug,
                'seo_title' => $content['seo_title'],
                'seo_description' => $content['seo_description'],
                'is_indexable' => $isIndexable,
                'canonical_url' => null,
                'include_sitename' => $slug !== 'blog-parent',
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        if (! DB::table('seo_settings')->exists()) {
            DB::table('seo_settings')->insert([
                'sitename' => '',
                'sitename_separator' => '|',
                'sitename_position' => 'end',
                'site_description' => null,
                'favicon_id' => null,
                'default_indexable' => true,
                'robots_txt' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $patterns = [
            [
                'type' => 'blog_category',
                'seo_title_pattern' => 'Blog about {title}',
                'seo_description_pattern' => 'Articles and posts in {title}',
                'is_indexable' => true,
                'canonical_url_pattern' => null,
                'include_sitename' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'type' => 'blog_post',
                'seo_title_pattern' => '{title}',
                'seo_description_pattern' => null,
                'is_indexable' => true,
                'canonical_url_pattern' => null,
                'include_sitename' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ],
        ];
        foreach ($patterns as $p) {
            DB::table('seo_patterns')->insertOrIgnore($p);
        }
    }

    public function down(): void
    {
        DB::table('seo_static_pages')->whereIn('slug', array_keys(SeoStaticPagesSeeder::$defaults))->delete();
        DB::table('seo_settings')->truncate();
        DB::table('seo_patterns')->whereIn('type', ['blog_category', 'blog_post'])->delete();
    }
};
