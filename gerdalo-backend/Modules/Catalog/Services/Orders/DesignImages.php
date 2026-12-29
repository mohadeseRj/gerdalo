<?php

namespace Modules\Catalog\Services\Orders;

use App\Services\MarketplaceSettings;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\RasterImage;

/** A raster file of a custom design job: a reference, a preview or a print file (F-356). */
final class DesignImages
{
    /**
     * @return array{path: string, mime: string, width: int, height: int, hash: string}
     * @throws ValidationException with "format", "size" or "pixels" on the given field
     */
    public static function read(UploadedFile $file, string $field): array
    {
        $fail = fn (string $code) => throw ValidationException::withMessages([$field => $code]);
        $path = $file->getRealPath();
        $size = $path ? filesize($path) : false;
        if (!$size) $fail('format');
        if ($size > (int) MarketplaceSettings::read()['values']['print_mb'] * 1024 * 1024) $fail('size');
        $info = @getimagesize($path);
        $mime = $info['mime'] ?? null;
        if (!in_array($mime, ['image/png', 'image/jpeg', 'image/webp'], true) || !RasterImage::hasCompleteContainer($path, $mime)) $fail('format');
        [$width, $height] = $info;
        $memory = ini_parse_quantity(ini_get('memory_limit'));
        if ($width * $height > 64_000_000
            || ($memory > 0 && $mime !== 'image/png' && $memory - memory_get_usage(true) < $width * $height * 6 + 16 * 1024 * 1024)) $fail('pixels');

        return compact('path', 'mime', 'width', 'height') + ['hash' => hash_file('sha256', $path)];
    }

    /** The print shop and the panel get PNG; a PNG is kept byte for byte. */
    public static function png(array $file): string
    {
        if ($file['mime'] === 'image/png') return file_get_contents($file['path']);
        $image = imagecreatefromstring(file_get_contents($file['path']));
        imagepalettetotruecolor($image);
        imagesavealpha($image, true);
        ob_start();
        imagepng($image);

        return ob_get_clean();
    }
}
