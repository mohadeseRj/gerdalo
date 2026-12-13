<?php

namespace Modules\Website\Blog\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\Media\Models\Media;

class BlogAuthor extends Model
{
    use SoftDeletes;

    protected $table = 'blog_authors';

    protected $fillable = [
        'name',
        'slug',
        'bio',
        'short_bio',
        'photo_id',
        'job_title',
        'socials',
        'meta_title',
        'meta_description',
    ];

    protected $casts = [
        'photo_id' => 'integer',
        'socials' => 'array',
        'deleted_at' => 'datetime',
    ];

    public function photo()
    {
        return $this->belongsTo(Media::class, 'photo_id');
    }

    public function blogs()
    {
        return $this->hasMany(Blog::class, 'author_id');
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

        return $media ? [
            'id' => $media->id,
            'url' => $media->url,
            'width' => $media->width,
            'height' => $media->height,
            'size_kb' => round($media->size / 1024, 2),
        ] : null;
    }

    public function formatForApi(bool $full = false): array
    {
        $arr = [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'short_bio' => $this->short_bio,
            'job_title' => $this->job_title,
            'photo' => $this->getPhotoForApi(),
        ];

        if ($full) {
            $arr['bio'] = $this->bio;
            $arr['socials'] = $this->socials ?? [];
            $arr['meta_title'] = $this->meta_title;
            $arr['meta_description'] = $this->meta_description;
            $arr['created_at'] = $this->created_at?->toIso8601String();
            $arr['updated_at'] = $this->updated_at?->toIso8601String();
        }

        return $arr;
    }
}
