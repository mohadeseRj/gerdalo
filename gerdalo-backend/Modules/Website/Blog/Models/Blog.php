<?php

namespace Modules\Website\Blog\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\Media\Models\Media;
use Modules\Catalog\Models\Product;

class Blog extends Model
{
    use SoftDeletes;

    protected $table = 'blogs';

    protected $attributes = ['locale' => 'fa'];

    protected $fillable = [
        'locale',
        'photo_id',
        'title',
        'slug',
        'summary',
        'blog_category_id',
        'author_id',
        'published_at',
        'body',
    ];

    protected $casts = [
        'photo_id' => 'integer',
        'blog_category_id' => 'integer',
        'author_id' => 'integer',
        'published_at' => 'datetime',
        'deleted_at' => 'datetime',
    ];

    public function photo()
    {
        return $this->belongsTo(Media::class, 'photo_id');
    }

    public function category()
    {
        return $this->belongsTo(BlogCategory::class, 'blog_category_id');
    }

    public function author()
    {
        return $this->belongsTo(BlogAuthor::class, 'author_id');
    }

    public function tags()
    {
        return $this->belongsToMany(BlogTag::class, 'blog_blog_tag', 'blog_id', 'blog_tag_id');
    }

    public function relatedBlogs()
    {
        return $this->belongsToMany(Blog::class, 'blog_related', 'blog_id', 'related_blog_id');
    }

    public function comments()
    {
        return $this->hasMany(BlogComment::class);
    }

    public function products()
    {
        return $this->belongsToMany(Product::class, 'blog_products')->orderByPivot('position');
    }

    /**
     * Scope: only published blogs (published_at set and in the past).
     */
    public function scopePublished($query)
    {
        return $query->whereNotNull('published_at')->where('published_at', '<=', now());
    }

    public function scopePublishedIn(Builder $query, string $locale): Builder
    {
        return $query->publishedInActiveLanguage()->where('blogs.locale', $locale);
    }

    public function scopePublishedInActiveLanguage(Builder $query): Builder
    {
        return $query->published()
            ->whereExists(fn ($languages) => $languages->selectRaw('1')->from('languages')
                ->whereColumn('languages.code', 'blogs.locale')->where('languages.is_active', true));
    }

    public function getPhotoForApi(): ?array
    {
        if (! $this->photo_id) {
            return null;
        }
        if (! $this->relationLoaded('photo')) {
            $this->load('photo');
        }
        $media = $this->photo;

        return $media && !$media->is_private ? [
            'id' => $media->id,
            'url' => $media->url,
            'width' => $media->width,
            'height' => $media->height,
            'size_kb' => round($media->size / 1024, 2),
        ] : null;
    }
}
