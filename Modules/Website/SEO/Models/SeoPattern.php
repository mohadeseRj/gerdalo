<?php

namespace Modules\Website\SEO\Models;

use Illuminate\Database\Eloquent\Model;

class SeoPattern extends Model
{
    public const TYPE_BLOG_CATEGORY = 'blog_category';

    public const TYPE_BLOG_POST = 'blog_post';

    protected $table = 'seo_patterns';

    protected $fillable = [
        'type',
        'seo_title_pattern',
        'seo_description_pattern',
        'is_indexable',
        'canonical_url_pattern',
        'include_sitename',
    ];

    protected $casts = [
        'is_indexable' => 'boolean',
        'include_sitename' => 'boolean',
    ];
}
