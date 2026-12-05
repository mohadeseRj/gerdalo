<?php

namespace Modules\Website\SEO\Models;

use Illuminate\Database\Eloquent\Model;

class SeoOverride extends Model
{
    public const ENTITY_BLOG_CATEGORY = 'blog_category';

    public const ENTITY_BLOG_POST = 'blog_post';

    protected $table = 'seo_overrides';

    protected $fillable = [
        'entity_type',
        'entity_id',
        'seo_title',
        'seo_description',
        'is_indexable',
        'canonical_url',
        'include_sitename',
        'og_title',
        'og_description',
        'og_image',
        'og_url',
        'og_type',
    ];

    protected $casts = [
        'entity_id' => 'integer',
        'is_indexable' => 'boolean',
        'include_sitename' => 'boolean',
    ];
}
