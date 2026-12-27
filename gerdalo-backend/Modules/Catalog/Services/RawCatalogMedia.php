<?php

namespace Modules\Catalog\Services;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Media\Models\Media;
use ZipArchive;

final class RawCatalogMedia
{
    public const PRIVATE_DISK = 'catalog_print_files';

    public function eligible(string $kind): Builder
    {
        if ($kind === 'model3d') return Media::query()->private()->where('disk', self::PRIVATE_DISK)->where('mime_type', 'model/gltf-binary');
        return $kind === 'photo'
            ? Media::query()->public()->images()->where('disk', 'public')->whereIn('mime_type', array_keys(RasterImage::MIME_EXTENSIONS))
                ->where('size', '<=', config('catalog.raw_models.photo_max_kb') * 1024)
            : Media::query()->private()->where('disk', self::PRIVATE_DISK)->where('mime_type', '!=', 'model/gltf-binary');
    }

    public function upload(UploadedFile $file, string $kind, int $userId): Media
    {
        $original = Str::limit(preg_replace('/[^\pL\pN ._()\-]/u', '_', $file->getClientOriginalName()) ?: 'file', 180, '');
        $extension = strtolower($file->getClientOriginalExtension());
        $mime = RasterImage::mime($file);
        $disk = $kind === 'photo' ? 'public' : self::PRIVATE_DISK;
        if ($kind === 'photo') {
            try {
                $encoded = RasterImage::catalogPreview($file);
            } catch (ValidationException) {
                throw ValidationException::withMessages(['file' => 'یک عکس سالم PNG، JPG یا WEBP انتخاب کنید.']);
            }
            $extension = 'webp';
            $mime = 'image/webp';
            $size = strlen($encoded);
            [$width, $height] = getimagesizefromstring($encoded);
            if ($size > config('catalog.raw_models.photo_max_kb') * 1024) {
                throw ValidationException::withMessages(['file' => 'حجم عکس باید حداکثر ۵ مگابایت باشد.']);
            }
        } elseif ($kind === 'model3d') {
            $size = $file->getSize();
            $content = file_get_contents($file->getRealPath());
            $header = strlen($content) >= 20 ? unpack('Vversion/Vlength/VjsonLength/Vchunk', substr($content, 4, 16)) : [];
            $json = json_decode(substr($content, 20, $header['jsonLength'] ?? 0), true);
            if ($extension !== 'glb' || !str_starts_with($content, 'glTF') || ($header['version'] ?? 0) !== 2
                || $header['length'] !== $size || $header['chunk'] !== 0x4E4F534A || ($json['asset']['version'] ?? '') !== '2.0'
                || str_contains(json_encode($json), '"uri"')) {
                throw ValidationException::withMessages(['file' => 'یک مدل GLB نسخهٔ ۲ با منابع داخلی انتخاب کنید.']);
            }
            $mime = 'model/gltf-binary';
        } else {
            if (! $this->validPrintFile($file->getRealPath(), $extension, $mime)) {
                throw ValidationException::withMessages(['file' => 'نوع واقعی فایل باید ZIP، PSD، AI یا PDF باشد.']);
            }
            $size = $file->getSize();
        }

        $name = Str::uuid().'.'.$extension;
        $path = 'catalog/raw/'.$name;
        $storage = Storage::disk($disk);
        $written = $kind === 'photo'
            ? $storage->put($path, $encoded, 'public')
            : $storage->putFileAs('catalog/raw', $file, $name, 'private');
        abort_unless($written, 500, 'ذخیرهٔ فایل انجام نشد.');
        try {
            return Media::create([
                'user_id' => $userId, 'filename' => $name, 'original_filename' => $original,
                'type' => $kind === 'photo' ? Media::TYPE_IMAGE : Media::TYPE_DOCUMENT,
                'mime_type' => $mime, 'disk' => $disk, 'path' => $path, 'is_private' => $kind !== 'photo',
                'size' => $size, 'width' => $width ?? null, 'height' => $height ?? null,
            ]);
        } catch (\Throwable $error) {
            $storage->delete($path);
            throw $error;
        }
    }

    public function present(Media $media): array
    {
        return [
            'id' => $media->id, 'name' => $media->original_filename,
            'url' => $media->is_private ? null : $media->url, 'size' => $media->size,
        ];
    }

    private function validPrintFile(string $path, string $extension, string $mime): bool
    {
        $head = file_get_contents($path, false, null, 0, 4096) ?: '';
        $pdf = $mime === 'application/pdf' && str_starts_with($head, '%PDF-');
        if ($extension === 'zip' && in_array($mime, ['application/zip', 'application/x-zip', 'application/x-zip-compressed'], true)) {
            $zip = new ZipArchive;
            if ($zip->open($path, ZipArchive::CHECKCONS | ZipArchive::RDONLY) !== true) {
                return false;
            }

            return $zip->close();
        }

        return match ($extension) {
            'pdf' => $pdf,
            'ai' => $pdf || ($mime === 'application/postscript' && str_starts_with($head, '%!PS-Adobe-')
                && preg_match('/^%%Creator:[^\r\n]*Adobe Illustrator/mi', $head)),
            'psd' => in_array($mime, ['image/vnd.adobe.photoshop', 'image/x-photoshop', 'application/x-photoshop'], true)
                && str_starts_with($head, "8BPS\0\1"),
            default => false,
        };
    }
}
