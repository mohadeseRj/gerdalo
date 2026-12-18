<?php

namespace Modules\Media\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Storage;
use Modules\Users\Models\User;

class Media extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'media';

    protected $fillable = [
        'user_id',
        'filename',
        'original_filename',
        'mime_type',
        'size',
        'disk',
        'path',
        'type',
        'width',
        'height',
        'is_private',
        'metadata',
        'alt_text',
        'description',
    ];

    protected $casts = [
        'size' => 'integer',
        'width' => 'integer',
        'height' => 'integer',
        'is_private' => 'boolean',
        'metadata' => 'array',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
        'deleted_at' => 'datetime',
    ];

    protected $hidden = [
        'deleted_at',
    ];

    protected $appends = [
        'url',
        'full_path',
    ];

    /**
     * Media types constants
     */
    public const TYPE_IMAGE = 'image';

    public const TYPE_VIDEO = 'video';

    public const TYPE_AUDIO = 'audio';

    public const TYPE_DOCUMENT = 'document';

    public const TYPE_OTHER = 'other';

    /**
     * Allowed image mime types
     */
    public const ALLOWED_IMAGE_TYPES = [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/gif',
        'image/webp',
        'image/svg+xml',
    ];

    /**
     * Maximum file sizes (in bytes)
     */
    public const MAX_IMAGE_SIZE = 10485760; // 10MB

    public const MAX_VIDEO_SIZE = 104857600; // 100MB

    public const MAX_DOCUMENT_SIZE = 52428800; // 50MB

    /**
     * Boot the model
     */
    protected static function boot()
    {
        parent::boot();

        // Delete physical file when model is force deleted
        static::forceDeleted(function ($media) {
            if ($media->path && Storage::disk($media->disk)->exists($media->path)) {
                Storage::disk($media->disk)->delete($media->path);
            }
        });
    }

    /**
     * Relationships
     */
    public function user()
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Scopes
     */
    public function scopePublic($query)
    {
        return $query->where('is_private', false);
    }

    public function scopePrivate($query)
    {
        return $query->where('is_private', true);
    }

    public function scopeByType($query, string $type)
    {
        return $query->where('type', $type);
    }

    public function scopeImages($query)
    {
        return $query->where('type', self::TYPE_IMAGE);
    }

    public function scopeVideos($query)
    {
        return $query->where('type', self::TYPE_VIDEO);
    }

    public function scopeDocuments($query)
    {
        return $query->where('type', self::TYPE_DOCUMENT);
    }

    public function scopeForUser($query, int $userId)
    {
        return $query->where('user_id', $userId);
    }

    /**
     * Accessors
     */
    public function getUrlAttribute(): ?string
    {
        if (! $this->path || $this->disk === 'catalog_print_files') {
            return null;
        }

        if ($this->disk === 'public') {
            $base = rtrim((string) config('app.media_url', config('app.url')), '/');

            return $base.'/storage/'.ltrim(str_replace('\\', '/', $this->path), '/');
        }

        return Storage::disk($this->disk)->url($this->path);
    }

    public function getFullPathAttribute(): ?string
    {
        if (! $this->path || $this->disk === 'catalog_print_files') {
            return null;
        }

        return Storage::disk($this->disk)->path($this->path);
    }

    public function getSizeInKbAttribute(): float
    {
        return round($this->size / 1024, 2);
    }

    public function getSizeInMbAttribute(): float
    {
        return round($this->size / 1048576, 2);
    }

    /**
     * Standard avatar object for API responses. Use everywhere user avatar is returned.
     *
     * @return array{id: int, url: string|null, width: int|null, height: int|null, size_kb: float}
     */
    public function toAvatarArray(): array
    {
        return [
            'id' => $this->id,
            'url' => $this->url,
            'width' => $this->width,
            'height' => $this->height,
            'size_kb' => $this->size_in_kb,
        ];
    }

    /**
     * Helper methods
     */
    public function isImage(): bool
    {
        return $this->type === self::TYPE_IMAGE;
    }

    public function isVideo(): bool
    {
        return $this->type === self::TYPE_VIDEO;
    }

    public function isDocument(): bool
    {
        return $this->type === self::TYPE_DOCUMENT;
    }

    public function isPublic(): bool
    {
        return ! $this->is_private;
    }

    public function isPrivate(): bool
    {
        return $this->is_private;
    }

    /**
     * Determine media type from mime type
     */
    public static function determineTypeFromMime(string $mimeType): string
    {
        if (str_starts_with($mimeType, 'image/')) {
            return self::TYPE_IMAGE;
        }

        if (str_starts_with($mimeType, 'video/')) {
            return self::TYPE_VIDEO;
        }

        if (str_starts_with($mimeType, 'audio/')) {
            return self::TYPE_AUDIO;
        }

        $documentTypes = [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'text/plain',
        ];

        if (in_array($mimeType, $documentTypes)) {
            return self::TYPE_DOCUMENT;
        }

        return self::TYPE_OTHER;
    }
}
