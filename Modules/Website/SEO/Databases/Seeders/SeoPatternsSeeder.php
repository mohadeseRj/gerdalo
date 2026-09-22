<?php

namespace Modules\Website\SEO\Databases\Seeders;

use Illuminate\Database\Seeder;
use Modules\Website\SEO\Models\SeoPattern;

class SeoPatternsSeeder extends Seeder
{
    public function run(): void
    {
        $patterns = [
            [
                'type' => SeoPattern::TYPE_BLOG_CATEGORY,
                'seo_title_pattern' => 'Blog about {title}',
                'seo_description_pattern' => 'Articles and posts in {title}',
                'is_indexable' => true,
                'canonical_url_pattern' => null,
                'include_sitename' => true,
            ],
            [
                'type' => SeoPattern::TYPE_BLOG_POST,
                'seo_title_pattern' => '{title}',
                'seo_description_pattern' => null,
                'is_indexable' => true,
                'canonical_url_pattern' => null,
                'include_sitename' => true,
            ],
        ];
        foreach ($patterns as $p) {
            SeoPattern::firstOrCreate(
                ['type' => $p['type']],
                $p
            );
        }
    }
}
