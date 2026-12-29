<?php

namespace Modules\Catalog\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\Design;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Models\DesignVersion;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerTerms;
use RuntimeException;
use Throwable;

final class DesignFiles
{
    public const DISK = 'designer_files';

    public function __construct(private DesignerTerms $terms) {}

    public function upload(User $owner, DesignerProductType $policy, UploadedFile $file, ?Design $existing, bool $submitForReview = true): DesignVersion
    {
        $this->terms->ensureCanSubmit($owner);
        [$metadata, $preview] = $this->prepare($file, $policy);
        $stem = (string) Str::uuid();
        $extension = RasterImage::MIME_EXTENSIONS[$metadata['mime_type']][0];
        $original = "original/$stem.$extension";
        $thumbnail = "preview/$stem.webp";
        $disk = Storage::disk(self::DISK);
        try {
            return DB::transaction(function () use ($owner, $policy, $file, $existing, $metadata, $preview, $disk, $original, $thumbnail, $submitForReview) {
                $owner = User::query()->lockForUpdate()->findOrFail($owner->id);
                if ($submitForReview) $this->terms->ensureCanSubmit($owner);
                $current = DesignerProductType::query()->lockForUpdate()->findOrFail($policy->getKey());
                abort_unless((int) $current->version === (int) $policy->version, 409);
                $design = $existing
                    ? Design::query()->ownedByDesigner($owner->id)->lockForUpdate()->findOrFail($existing->id)
                    : Design::create(['designer_id' => $owner->id, 'product_type' => $policy->getKey()]);
                $version = $design->versions()->max('version') + 1;
                if (! $disk->putFileAs('original', $file, basename($original)) || ! $disk->put($thumbnail, $preview)) {
                    throw new RuntimeException('Unable to write design files.');
                }

                if ($submitForReview) \Modules\Users\Notifications\NoticePublisher::admins('admin_review');
                return $design->versions()->create($metadata + [
                    'version' => $version, 'original_path' => $original, 'preview_path' => $thumbnail,
                    'review_status' => $submitForReview ? null : 'draft',
                ]);
            });
        } catch (Throwable $exception) {
            try {
                $disk->delete([$original, $thumbnail]);
            } catch (Throwable $failure) {
                report($failure);
            }
            throw $exception;
        }
    }

    /** The small, marked copy shown to the public. The stored files stay as they are. */
    public function publicPreview(DesignVersion $version): string
    {
        $disk = Storage::disk(self::DISK);
        $path = "public-preview/$version->id.webp";
        if (!$disk->exists($path)) {
            $source = $disk->get($version->preview_path);
            abort_unless($source && ($image = @imagecreatefromstring($source)), 404);
            $scale = min(1, 900 / max(imagesx($image), imagesy($image)));
            if ($scale < 1) $image = imagescale($image, max(1, (int) round(imagesx($image) * $scale)));
            imagepalettetotruecolor($image);
            Watermark::apply($image);
            ob_start();
            imagewebp($image, null, 80);
            $disk->put($path, ob_get_clean());
        }

        return $path;
    }

    private function prepare(UploadedFile $file, DesignerProductType $policy): array
    {
        $path = $file->getRealPath();
        $size = $path ? filesize($path) : false;
        if ($size === false || $size === 0) {
            $this->invalid('invalid');
        }
        if ($size > min($policy->max_bytes, DesignerProductType::MAX_BYTES)) {
            $this->invalid('size');
        }
        $mime = RasterImage::mime($file);
        $extension = strtolower($file->getClientOriginalExtension());
        if (! in_array($extension, RasterImage::MIME_EXTENSIONS[$mime] ?? [], true)) {
            $this->invalid('format');
        }
        $dimensions = @getimagesize($path);
        if (! $dimensions || $dimensions['mime'] !== $mime) {
            $this->invalid('invalid');
        }
        // Art of a custom design belongs to its buyer and cannot be published (F-356).
        $hash = hash_file('sha256', $path);
        if (DB::table('design_job_versions')->where('files', 'like', "%$hash%")->exists()
            || DB::table('design_job_references')->where('hash', $hash)->exists()) {
            $this->invalid('exclusive');
        }
        [$width, $height] = $dimensions;
        if ($width < $policy->min_width || $height < $policy->min_height) {
            $this->invalid('dimensions');
        }
        if ($width > intdiv($policy->max_pixels, $height)) {
            $this->invalid('pixels');
        }
        $memory = ini_parse_quantity(ini_get('memory_limit'));
        if ($memory > 0 && $memory - memory_get_usage(true) < ($width * $height * 8 + $size * 2 + 16 * 1024 * 1024)) {
            $this->invalid('pixels');
        }
        if (! RasterImage::hasCompleteContainer($path, $mime)) {
            $this->invalid('invalid');
        }
        try {
            set_error_handler(static fn ($severity, $message) => throw new \ErrorException($message, 0, $severity), E_WARNING);
            $preview = RasterImage::preview($file, 1200, 1200, 82);
        } catch (\Exception $exception) {
            $this->invalid('invalid');
        } finally {
            restore_error_handler();
        }
        $name = basename(str_replace('\\', '/', $file->getClientOriginalName()));
        $name = preg_replace('/\p{C}+/u', '', $name) ?: 'design.'.$extension;

        return [[
            'original_name' => mb_substr($name, 0, 255), 'mime_type' => $mime,
            'width' => $width, 'height' => $height, 'size_bytes' => $size, 'sha256' => hash_file('sha256', $path),
        ], $preview];
    }

    private function invalid(string $reason): never
    {
        throw ValidationException::withMessages(['file' => ['design.'.$reason]]);
    }
}
