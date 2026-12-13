<?php

namespace Modules\Website\SEO\Models;

use Illuminate\Database\Eloquent\Model;
use Modules\Media\Models\Media;

class SeoSetting extends Model
{
    public const SITENAME_POSITION_NO = 'no';

    public const SITENAME_POSITION_BEGINNING = 'beginning';

    public const SITENAME_POSITION_END = 'end';

    public const TEXT_DIRECTION_LTR = 'ltr';

    public const TEXT_DIRECTION_RTL = 'rtl';

    protected $table = 'seo_settings';

    protected $fillable = [
        'sitename',
        'sitename_separator',
        'sitename_position',
        'site_description',
        'favicon_id',
        'default_indexable',
        'robots_txt',
        'theme_colors',
        'text_direction',
    ];

    protected $casts = [
        'favicon_id' => 'integer',
        'default_indexable' => 'boolean',
        'theme_colors' => 'array',
    ];

    public function favicon()
    {
        return $this->belongsTo(Media::class, 'favicon_id');
    }

    public function getFaviconForApi(): ?array
    {
        if (! $this->favicon_id) {
            return null;
        }
        if (! $this->relationLoaded('favicon')) {
            $this->load('favicon');
        }
        $media = $this->favicon;

        return $media ? [
            'id' => $media->id,
            'url' => $media->url,
            'width' => $media->width,
            'height' => $media->height,
            'size_kb' => round($media->size / 1024, 2),
        ] : null;
    }
}
