<?php

namespace Modules\Website\Pages\Models;

use Illuminate\Database\Eloquent\Model;
use Modules\Media\Models\Media;

class Page extends Model
{
    protected $table = 'pages';

    protected $fillable = [
        'photo_id',
        'title',
        'slug',
        'description',
        'body',
        'meta',
    ];

    protected $casts = [
        'photo_id' => 'integer',
        'meta' => 'array',
        'updated_at' => 'datetime',
        'created_at' => 'datetime',
    ];

    public function photo()
    {
        return $this->belongsTo(Media::class, 'photo_id');
    }

    /**
     * Format featured image for API (same structure as Blog).
     */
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
}
