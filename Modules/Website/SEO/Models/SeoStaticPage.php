<?php

namespace Modules\Website\SEO\Models;

use Illuminate\Database\Eloquent\Model;

class SeoStaticPage extends Model
{
    protected $table = 'seo_static_pages';

    protected $fillable = [
        'slug',
        'seo_title',
        'seo_description',
        'is_indexable',
        'canonical_url',
        'include_sitename',
    ];

    protected $casts = [
        'is_indexable' => 'boolean',
        'include_sitename' => 'boolean',
    ];
}
