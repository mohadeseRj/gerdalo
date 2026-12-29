<?php

namespace Modules\Catalog\Services\Orders;

use GdImage;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Http\Controllers\RawCatalogController;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\DesignFiles;
use Modules\Catalog\Services\DesignPages;
use Modules\Catalog\Services\EditorProjects;
use Modules\Media\Models\Media;

/**
 * The order's own copy of what has to be printed (F-220). Once written, editing or deleting a
 * design, or changing a product, changes nothing here.
 */
final class OrderArtwork
{
    /** What a ready product prints today; stored on the order line when the order is placed. */
    public static function source(object $product, int $sourceVariant): ?array
    {
        if (!($product->design_version_id ?? null)) return null;
        $model = self::model($sourceVariant);
        $area = DB::table('catalog_model_print_areas')->where('product_model_id', $model->id)->orderBy('position')->first();
        $file = DesignVersion::find($product->design_version_id);
        if (!$area || !$file) return null;
        $studio = DB::table('studio_work_products')->where('product_id', $product->id)->value('snapshot');
        if ($studio) {
            $layout = DesignPages::layout($area, $file, json_decode($studio, true)['models'][$model->id] ?? []);
        } else {
            // Placed by hand in the panel, as a share of the product photo; the frame maps it back.
            $frame = $model->raw_settings['area_details'][0]['frame'] ?? ['x' => 0, 'y' => 0, 'width' => 1, 'height' => 1];
            $place = json_decode($product->ready_configuration ?? 'null', true)['placement'] ?? null;
            if (!$place) {
                $layout = DesignPages::layout($area, $file, []);
            } else {
                $width = $place['width'] / 100 / $frame['width'];
                $height = $place['height'] / 100 / $frame['height'];
                $layout = [
                    'x' => ($place['x'] / 100 - $frame['x']) / $frame['width'] + $width / 2,
                    'y' => ($place['y'] / 100 - $frame['y']) / $frame['height'] + $height / 2,
                    'width' => $width, 'height' => $height,
                ];
            }
        }

        return ['version' => (int) $file->id, 'layout' => $layout, 'area' => [
            'name' => $area->name, 'width_mm' => (float) $area->width_mm, 'height_mm' => (float) $area->height_mm,
            'pixel_width' => (int) $area->pixel_width, 'pixel_height' => (int) $area->pixel_height,
        ]];
    }

    /** Writes the files of every line that has none yet; safe to call again. */
    public function freeze(int $order): void
    {
        // The files of a pack line come with the approval of its design, never before.
        foreach (DB::table('order_lines')->where('order_id', $order)->whereNull('print_files')->whereNull('pack_id')->orderBy('id')->get() as $line) {
            // Each version of the buyer's design gets its own folder, so a revision overwrites nothing.
            $folder = "orders/$order/{$line->id}".($line->print_revision ? "/{$line->print_revision}" : '');
            $pages = match (true) {
                $line->design_version_id !== null => $this->approved($line, DB::table('design_job_versions')->find($line->design_version_id), $folder),
                $line->project_id !== null => $this->copied($line, $folder),
                $line->print_source !== null => [$this->rendered(json_decode($line->print_source, true), $folder)],
                default => [],
            };
            foreach ($pages as &$page) $page['preview'] = $this->preview($line, $page, $folder);
            unset($page);
            DB::table('order_lines')->where('id', $line->id)->update(['print_files' => json_encode($pages, JSON_THROW_ON_ERROR)]);
        }
    }

    /** Writes the approved version of a custom design as the print files of its pack lines (F-288). */
    public function designed(int $order, array $lines, object $version): void
    {
        foreach ($lines as $line) {
            $folder = "orders/$order/{$line->id}/v{$version->number}";
            $pages = $this->approved($line, $version, $folder);
            foreach ($pages as &$page) $page['preview'] = $this->preview($line, $page, $folder);
            unset($page);
            DB::table('order_lines')->where('id', $line->id)->update(['print_files' => json_encode($pages, JSON_THROW_ON_ERROR)]);
        }
    }

    /** The order's own copy of an approved custom design. */
    private function approved(object $line, object $version, string $folder): array
    {
        $disk = EditorProjects::disk();
        $pages = [];
        foreach (json_decode($version->files, true, flags: JSON_THROW_ON_ERROR)['places'] as $place) {
            $file = "$folder/{$place['place']}.png";
            $disk->put($file, $disk->get($place['file']));
            $pages[] = ['page' => $place['place'], 'name' => $place['name'], 'width_cm' => $place['width_cm'],
                'height_cm' => $place['height_cm'], 'layers' => [$place['layer']], 'file' => $file];
        }

        return $pages;
    }

    /** The buyer's own design was composed when it went to the cart; its files are copied. */
    private function copied(object $line, string $folder): array
    {
        $disk = EditorProjects::disk();
        $source = EditorProjects::folder($line->project_id)."/print/{$line->print_revision}";
        $pages = [];
        foreach (json_decode($disk->get("$source/brief.json"), true, flags: JSON_THROW_ON_ERROR) as $page) {
            if ($page['item'] !== 0) continue;
            $file = "$folder/{$page['page']}.png";
            $disk->put($file, $disk->get("$source/0-{$page['page']}.png"));
            $pages[] = ['page' => $page['page'], 'name' => $page['name'], 'width_cm' => $page['width_cm'],
                'height_cm' => $page['height_cm'], 'layers' => $page['layers'], 'file' => $file];
        }

        return $pages;
    }

    private function rendered(array $source, string $folder): array
    {
        $area = $source['area'];
        $layout = $source['layout'];
        $version = DesignVersion::findOrFail($source['version']);
        $art = imagecreatefromstring(Storage::disk(DesignFiles::DISK)->get($version->original_path));
        $canvas = $this->canvas($area['pixel_width'], $area['pixel_height']);
        $width = max(1, (int) round($area['pixel_width'] * $layout['width']));
        $height = max(1, (int) round($area['pixel_height'] * $layout['height']));
        imagealphablending($canvas, true);
        imagecopyresampled($canvas, $art, (int) round($area['pixel_width'] * $layout['x'] - $width / 2),
            (int) round($area['pixel_height'] * $layout['y'] - $height / 2), 0, 0, $width, $height, imagesx($art), imagesy($art));
        $file = "$folder/0.png";
        EditorProjects::disk()->put($file, $this->png($canvas));

        return ['page' => 0, 'name' => $area['name'], 'width_cm' => $area['width_mm'] / 10, 'height_cm' => $area['height_mm'] / 10,
            'layers' => [[
                'x_cm' => $layout['x'] * $area['width_mm'] / 10, 'y_cm' => $layout['y'] * $area['height_mm'] / 10,
                'width_cm' => $layout['width'] * $area['width_mm'] / 10, 'height_cm' => $layout['height'] * $area['height_mm'] / 10,
                'angle' => 0,
            ]],
            'file' => $file];
    }

    /** A small picture of the print laid on the ordered color; on its own when there is no photo. */
    private function preview(object $line, array $page, string $folder): string
    {
        $disk = EditorProjects::disk();
        $print = imagecreatefromstring($disk->get($page['file']));
        $model = self::model($line->source_variant_id);
        $color = json_decode($line->label, true)['fa']['color_key'] ?? null;
        $detail = $model->raw_settings['area_details'][$page['page']] ?? [];
        $photos = RawCatalogController::photoRows([$model->id]);
        if (($detail['side'] ?? 'front') === 'front') {
            $photo = RawCatalogController::defaultPhoto($photos->where('color_key', $color)) ?? RawCatalogController::defaultPhoto($photos);
        } else {
            $side = collect($model->raw_settings['extra_photos'] ?? [])
                ->first(fn ($extra) => $extra['color_key'] === $color && $extra['side'] === $detail['side']);
            $photo = $side ? Media::find($side['media_id']) : null;
        }
        // A missing photo only costs the mock-up, never the print file.
        $bytes = $photo ? rescue(fn () => Storage::disk($photo->disk)->get($photo->path), null, false) : null;
        $base = $bytes ? @imagecreatefromstring($bytes) : false;
        if (!$base) return $this->small($print, "$folder/{$page['page']}.preview.png");
        imagepalettetotruecolor($base);
        imagealphablending($base, true);
        $frame = $detail['frame'] ?? ['x' => .25, 'y' => .25, 'width' => .5, 'height' => .5];
        // The print keeps its own proportion inside the frame of the photo.
        $scale = min($frame['width'] * imagesx($base) / imagesx($print), $frame['height'] * imagesy($base) / imagesy($print));
        $width = max(1, (int) round(imagesx($print) * $scale));
        $height = max(1, (int) round(imagesy($print) * $scale));
        imagecopyresampled($base, $print,
            (int) round(($frame['x'] + $frame['width'] / 2) * imagesx($base) - $width / 2),
            (int) round(($frame['y'] + $frame['height'] / 2) * imagesy($base) - $height / 2),
            0, 0, $width, $height, imagesx($print), imagesy($print));

        return $this->small($base, "$folder/{$page['page']}.preview.png");
    }

    private function small(GdImage $image, string $path): string
    {
        $scale = min(1, 700 / max(imagesx($image), imagesy($image)));
        $width = max(1, (int) round(imagesx($image) * $scale));
        $height = max(1, (int) round(imagesy($image) * $scale));
        $small = $this->canvas($width, $height);
        imagecopyresampled($small, $image, 0, 0, 0, 0, $width, $height, imagesx($image), imagesy($image));
        EditorProjects::disk()->put($path, $this->png($small));

        return $path;
    }

    private function canvas(int $width, int $height): GdImage
    {
        $image = imagecreatetruecolor($width, $height);
        imagealphablending($image, false);
        imagesavealpha($image, true);
        imagefill($image, 0, 0, imagecolorallocatealpha($image, 0, 0, 0, 127));

        return $image;
    }

    private function png(GdImage $image): string
    {
        imagesavealpha($image, true);
        ob_start();
        imagepng($image);

        return ob_get_clean();
    }

    private static function model(int $variant): ProductModel
    {
        return ProductModel::findOrFail(DB::table('catalog_variants')->where('id', $variant)->value('product_model_id'));
    }
}
