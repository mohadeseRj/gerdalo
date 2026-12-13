<?php

namespace Modules\Website\SEO\Models;

use Illuminate\Database\Eloquent\Model;

class SeoRedirect extends Model
{
    protected $table = 'seo_redirects';

    protected $fillable = [
        'old_url',
        'new_url',
        'code',
    ];

    protected $casts = [
        'code' => 'integer',
    ];
}
