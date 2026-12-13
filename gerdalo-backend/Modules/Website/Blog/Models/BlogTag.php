<?php

namespace Modules\Website\Blog\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class BlogTag extends Model
{
    use SoftDeletes;

    protected $table = 'blog_tags';

    protected $fillable = [
        'name',
        'slug',
    ];

    protected $casts = [
        'deleted_at' => 'datetime',
    ];

    public function blogs()
    {
        return $this->belongsToMany(Blog::class, 'blog_blog_tag', 'blog_tag_id', 'blog_id');
    }
}
