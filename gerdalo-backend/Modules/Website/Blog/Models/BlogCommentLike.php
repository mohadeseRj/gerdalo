<?php

namespace Modules\Website\Blog\Models;

use Illuminate\Database\Eloquent\Model;
use Modules\Users\Models\User;

class BlogCommentLike extends Model
{
    protected $table = 'blog_comment_likes';

    protected $fillable = [
        'blog_comment_id',
        'user_id',
    ];

    protected $casts = [
        'blog_comment_id' => 'integer',
        'user_id' => 'integer',
    ];

    public function comment()
    {
        return $this->belongsTo(BlogComment::class, 'blog_comment_id');
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
