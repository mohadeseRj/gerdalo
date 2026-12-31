<?php

namespace Modules\Catalog\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\ImageManager;

final class RasterImage
{
    public const MIME_EXTENSIONS = ['image/png' => ['png'], 'image/jpeg' => ['jpg', 'jpeg'], 'image/webp' => ['webp']];

    public static function mime(UploadedFile $file): string
    {
        return (new \finfo(FILEINFO_MIME_TYPE))->file($file->getRealPath()) ?: '';
    }

    public static function preview(UploadedFile $file, int $width, ?int $height, int $quality): string
    {
        return (string) (new ImageManager(new Driver()))->read($file->getRealPath())
            ->scaleDown(width: $width, height: $height)->toWebp($quality);
    }

    public static function catalogPreview(UploadedFile $file): string
    {
        $mime = self::mime($file);
        $path = $file->getRealPath();
        $size = @getimagesize($path);
        if (!in_array(strtolower($file->getClientOriginalExtension()), self::MIME_EXTENSIONS[$mime] ?? [], true)
            || !$size || $size[0] > config('catalog.images.max_width') || $size[1] > config('catalog.images.max_height')
            || !self::hasCompleteContainer($path, $mime)) {
            throw ValidationException::withMessages(['image' => 'Upload a complete JPG, PNG or WEBP within the configured dimensions.']);
        }
        try {
            return self::preview($file, config('catalog.images.max_width'), config('catalog.images.max_height'), config('catalog.images.thumbnail_quality'));
        } catch (\Intervention\Image\Exceptions\DecoderException) {
            throw ValidationException::withMessages(['image' => 'The uploaded file could not be decoded.']);
        }
    }

    public static function hasCompleteContainer(string $path, string $mime): bool
    {
        $bytes = file_get_contents($path);
        if ($bytes === false) {
            return false;
        }

        return self::hasCompleteBytes($bytes, $mime);
    }

    public static function hasCompleteBytes(string $bytes, string $mime): bool
    {
        return match ($mime) {
            'image/png' => self::pngIsComplete($bytes),
            'image/jpeg' => self::jpegIsComplete($bytes),
            'image/webp' => self::webpIsComplete($bytes),
            default => false,
        };
    }

    private static function pngIsComplete(string $bytes): bool
    {
        if (! str_starts_with($bytes, "\x89PNG\r\n\x1a\n")) {
            return false;
        }
        $size = strlen($bytes);
        $hasData = false;
        $offset = 8;
        while ($offset + 12 <= $size) {
            $length = unpack('N', $bytes, $offset)[1];
            $type = substr($bytes, $offset + 4, 4);
            $next = $offset + $length + 12;
            if ($next > $size || ! preg_match('/^[A-Za-z]{4}$/D', $type)
                || ($offset === 8 && ($type !== 'IHDR' || $length !== 13))) {
                return false;
            }
            if (! hash_equals(hash('crc32b', substr($bytes, $offset + 4, $length + 4), true), substr($bytes, $next - 4, 4))) {
                return false;
            }
            if ($type === 'IEND') {
                return $hasData && $length === 0 && $next === $size;
            }
            $hasData = $hasData || $type === 'IDAT';
            $offset = $next;
        }

        return false;
    }

    private static function jpegIsComplete(string $bytes): bool
    {
        if (! str_starts_with($bytes, "\xff\xd8") || ! str_ends_with($bytes, "\xff\xd9")) {
            return false;
        }
        $size = strlen($bytes);
        $offset = 2;
        $hasScan = false;
        $scanning = false;
        while ($offset + 1 < $size) {
            if ($scanning) {
                $marker = strpos($bytes, "\xff", $offset);
                if ($marker === false) {
                    return false;
                }
                $offset = $marker;
            } elseif ($bytes[$offset] !== "\xff") {
                return false;
            }
            while ($offset < $size && $bytes[$offset] === "\xff") {
                $offset++;
            }
            if ($offset === $size) {
                return false;
            }
            $marker = ord($bytes[$offset++]);
            if ($scanning && ($marker === 0 || ($marker >= 0xd0 && $marker <= 0xd7))) {
                continue;
            }
            if ($marker === 0xd9) {
                return $hasScan && $offset === $size;
            }
            if ($marker < 0xc0 || ($marker >= 0xd0 && $marker <= 0xd8) || $offset + 2 > $size) {
                return false;
            }
            $length = unpack('n', $bytes, $offset)[1];
            if ($length < 2 || $offset + $length > $size) {
                return false;
            }
            $offset += $length;
            $scanning = $marker === 0xda;
            $hasScan = $hasScan || $scanning;
        }

        return false;
    }

    private static function webpIsComplete(string $bytes): bool
    {
        $size = strlen($bytes);
        if ($size < 20 || substr($bytes, 0, 4) !== 'RIFF' || substr($bytes, 8, 4) !== 'WEBP'
            || unpack('V', $bytes, 4)[1] + 8 !== $size) {
            return false;
        }
        $offset = 12;
        $imageCount = 0;
        while ($offset + 8 <= $size) {
            $type = substr($bytes, $offset, 4);
            if (! in_array($type, ['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ICCP', 'EXIF', 'XMP '], true)) {
                return false;
            }
            $imageCount += (int) in_array($type, ['VP8 ', 'VP8L'], true);
            $length = unpack('V', $bytes, $offset + 4)[1];
            $offset += 8 + $length + ($length % 2);
        }

        return $offset === $size && $imageCount === 1;
    }
}
