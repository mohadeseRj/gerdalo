<?php

namespace Modules\Media\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Intervention\Image\ImageManager;
use Intervention\Image\Drivers\Gd\Driver;

class ImageProcessingService
{
    protected ImageManager $manager;

    /**
     * Avatar dimensions
     */
    public const AVATAR_SIZE = 400;
    public const AVATAR_QUALITY = 85;

    /**
     * Image quality settings
     */
    public const DEFAULT_QUALITY = 85;
    public const THUMBNAIL_SIZE = 300;
    public const MEDIUM_SIZE = 800;
    public const LARGE_SIZE = 1920;

    public function __construct()
    {
        $this->manager = new ImageManager(new Driver());
    }

    /**
     * Process avatar image
     * - Resize to square
     * - Compress
     * - Remove EXIF data
     * - Convert to WebP for better compression
     */
    public function processAvatar(UploadedFile $file): array
    {
        // Read the image
        $image = $this->manager->read($file->getRealPath());

        // Get original dimensions
        $originalWidth = $image->width();
        $originalHeight = $image->height();

        // Crop to square (center crop)
        $size = min($originalWidth, $originalHeight);
        $image->cover(self::AVATAR_SIZE, self::AVATAR_SIZE);

        // Remove EXIF data (automatically done when encoding)
        // Encode to WebP format with compression
        $encoded = $image->toWebp(self::AVATAR_QUALITY);

        // Generate unique filename
        $filename = $this->generateUniqueFilename('webp');
        $path = 'avatars/' . date('Y/m') . '/' . $filename;

        // Save to storage
        Storage::disk('public')->put($path, (string) $encoded);

        return [
            'path' => $path,
            'filename' => $filename,
            'mime_type' => 'image/webp',
            'size' => Storage::disk('public')->size($path),
            'width' => self::AVATAR_SIZE,
            'height' => self::AVATAR_SIZE,
            'metadata' => [
                'original_width' => $originalWidth,
                'original_height' => $originalHeight,
                'processed' => true,
                'exif_cleaned' => true,
                'format' => 'webp',
            ],
        ];
    }

    /**
     * Process general image upload
     * - Compress
     * - Remove EXIF data
     * - Optionally resize
     */
    public function processImage(
        UploadedFile $file,
        ?int $maxWidth = null,
        ?int $maxHeight = null,
        int $quality = self::DEFAULT_QUALITY,
        bool $convertToWebp = true
    ): array {
        // Read the image
        $image = $this->manager->read($file->getRealPath());

        // Get original dimensions
        $originalWidth = $image->width();
        $originalHeight = $image->height();

        // Resize if dimensions are specified
        if ($maxWidth || $maxHeight) {
            $image->scale($maxWidth, $maxHeight);
        }

        // Determine output format
        $extension = $convertToWebp ? 'webp' : $file->getClientOriginalExtension();
        $mimeType = $convertToWebp ? 'image/webp' : $file->getMimeType();

        // Encode with compression and EXIF removal
        if ($convertToWebp) {
            $encoded = $image->toWebp($quality);
        } else {
            // Use original format
            $encoded = match ($file->getMimeType()) {
                'image/jpeg', 'image/jpg' => $image->toJpeg($quality),
                'image/png' => $image->toPng(),
                'image/gif' => $image->toGif(),
                default => $image->toWebp($quality),
            };
        }

        // Generate unique filename
        $filename = $this->generateUniqueFilename($extension);
        $path = 'images/' . date('Y/m') . '/' . $filename;

        // Save to storage
        Storage::disk('public')->put($path, (string) $encoded);

        return [
            'path' => $path,
            'filename' => $filename,
            'mime_type' => $mimeType,
            'size' => Storage::disk('public')->size($path),
            'width' => $image->width(),
            'height' => $image->height(),
            'metadata' => [
                'original_width' => $originalWidth,
                'original_height' => $originalHeight,
                'original_mime_type' => $file->getMimeType(),
                'processed' => true,
                'exif_cleaned' => true,
                'quality' => $quality,
            ],
        ];
    }

    /**
     * Create thumbnail from image
     */
    public function createThumbnail(
        string $sourcePath,
        int $width = self::THUMBNAIL_SIZE,
        int $height = self::THUMBNAIL_SIZE,
        string $disk = 'public'
    ): array {
        $fullPath = Storage::disk($disk)->path($sourcePath);
        $image = $this->manager->read($fullPath);

        // Create thumbnail
        $image->cover($width, $height);

        // Encode to WebP
        $encoded = $image->toWebp(self::DEFAULT_QUALITY);

        // Generate thumbnail path
        $pathInfo = pathinfo($sourcePath);
        $thumbnailFilename = $pathInfo['filename'] . '_thumb.' . 'webp';
        $thumbnailPath = $pathInfo['dirname'] . '/thumbnails/' . $thumbnailFilename;

        // Save thumbnail
        Storage::disk($disk)->put($thumbnailPath, (string) $encoded);

        return [
            'path' => $thumbnailPath,
            'filename' => $thumbnailFilename,
            'width' => $width,
            'height' => $height,
        ];
    }

    /**
     * Validate image file with comprehensive security checks
     */
    public function validateImage(UploadedFile $file, int $maxSize = null): bool
    {
        // Check if file is an image by MIME type
        if (!str_starts_with($file->getMimeType(), 'image/')) {
            return false;
        }

        // Verify actual file content (not just extension)
        $allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
        if (!in_array($file->getMimeType(), $allowedMimeTypes)) {
            return false;
        }

        // Check file size
        $maxSize = $maxSize ?? 10 * 1024 * 1024; // 10MB default
        if ($file->getSize() > $maxSize) {
            return false;
        }

        // Check minimum file size (prevent empty/corrupt files)
        if ($file->getSize() < 100) { // Less than 100 bytes
            return false;
        }

        // Validate filename (prevent path traversal)
        $originalName = $file->getClientOriginalName();
        if (preg_match('/\.\./', $originalName) || preg_match('/[\/\\\\]/', $originalName)) {
            return false;
        }

        // Check if image is valid by actually reading it
        try {
            $image = $this->manager->read($file->getRealPath());
            
            // Validate dimensions
            $width = $image->width();
            $height = $image->height();
            
            if ($width <= 0 || $height <= 0) {
                return false;
            }

            // Check maximum dimensions (prevent DoS attacks)
            $maxDimension = 10000; // 10000px max
            if ($width > $maxDimension || $height > $maxDimension) {
                return false;
            }

            return true;
        } catch (\Exception $e) {
            return false;
        }
    }

    /**
     * Get image dimensions
     */
    public function getImageDimensions(UploadedFile $file): array
    {
        try {
            $image = $this->manager->read($file->getRealPath());
            return [
                'width' => $image->width(),
                'height' => $image->height(),
            ];
        } catch (\Exception $e) {
            return [
                'width' => 0,
                'height' => 0,
            ];
        }
    }

    /**
     * Generate unique filename
     */
    protected function generateUniqueFilename(string $extension): string
    {
        return Str::uuid() . '.' . $extension;
    }

    /**
     * Delete image from storage
     */
    public function deleteImage(string $path, string $disk = 'public'): bool
    {
        if (Storage::disk($disk)->exists($path)) {
            return Storage::disk($disk)->delete($path);
        }

        return false;
    }

    /**
     * Sanitize filename to prevent security issues
     */
    public function sanitizeFilename(string $filename): string
    {
        // Remove path traversal attempts
        $filename = basename($filename);
        
        // Remove special characters except dots, dashes, and underscores
        $filename = preg_replace('/[^a-zA-Z0-9._-]/', '_', $filename);
        
        // Remove multiple dots (potential double extension exploits)
        $filename = preg_replace('/\.+/', '.', $filename);
        
        // Limit filename length
        if (strlen($filename) > 255) {
            $pathInfo = pathinfo($filename);
            $extension = $pathInfo['extension'] ?? '';
            $name = substr($pathInfo['filename'], 0, 255 - strlen($extension) - 1);
            $filename = $name . '.' . $extension;
        }
        
        return $filename;
    }

    /**
     * Validate file upload security
     */
    public function validateFileUpload(UploadedFile $file, array $allowedMimeTypes, int $maxSize): bool
    {
        // Check if file is valid
        if (!$file->isValid()) {
            return false;
        }

        // Check MIME type
        if (!in_array($file->getMimeType(), $allowedMimeTypes)) {
            return false;
        }

        // Check file size
        if ($file->getSize() > $maxSize) {
            return false;
        }

        // Check minimum file size
        if ($file->getSize() < 10) {
            return false;
        }

        // Validate filename
        $originalName = $file->getClientOriginalName();
        if (preg_match('/\.\./', $originalName) || preg_match('/[\/\\\\]/', $originalName)) {
            return false;
        }

        // Check for PHP files or executable extensions
        $dangerousExtensions = ['php', 'phtml', 'php3', 'php4', 'php5', 'php7', 'phps', 'pht', 'phar', 'exe', 'sh', 'bat', 'cmd'];
        $extension = strtolower($file->getClientOriginalExtension());
        if (in_array($extension, $dangerousExtensions)) {
            return false;
        }

        return true;
    }
}
