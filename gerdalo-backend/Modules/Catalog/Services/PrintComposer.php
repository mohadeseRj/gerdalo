<?php

namespace Modules\Catalog\Services;

use GdImage;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Models\ProductModel;

final class PrintComposer
{
    private function canvas(int $w, int $h): GdImage
    {
        abort_if($w < 1 || $h < 1 || $w * $h > 25000000, 422, 'dimensions');
        $im = imagecreatetruecolor($w, $h);
        imagealphablending($im, false);
        imagesavealpha($im, true);
        imagefill($im, 0, 0, imagecolorallocatealpha($im, 0, 0, 0, 127));
        return $im;
    }

    private function draw(GdImage $out, array $layer, string $folder, array $area, int $model, bool $originals): void
    {
        $w = imagesx($out);
        $h = imagesy($out);
        $art = null;
        if ($layer['design'] ?? null) {
            // Gallery art is read from the designer's files; the browser only ever holds the public copy.
            abort_unless(DesignPages::allowed($layer['design'], $model), 422, 'design');
            $art = DesignVersion::findOrFail($layer['design']);
            $bytes = Storage::disk(DesignFiles::DISK)->get($originals ? $art->original_path : $art->preview_path);
        } else {
            $bytes = EditorProjects::disk()->get("$folder/assets/".$layer['asset']);
        }
        $source = $bytes ? imagecreatefromstring($bytes) : false;
        abort_unless($source, 422);
        $crop = $layer['crop'] ?? ['left' => 0, 'right' => 0, 'top' => 0, 'bottom' => 0];
        $sw = imagesx($source);
        $sh = imagesy($source);
        $cw = (int) round($sw * (1 - $crop['left'] - $crop['right']));
        $ch = (int) round($sh * (1 - $crop['top'] - $crop['bottom']));
        abort_if(!$cw || !$ch, 422);
        if ($layer['kind'] === 'image') {
            $ppi = min(25.4 * ($art?->width ?? $cw) / ($layer['width'] * $area['width_mm']),
                25.4 * ($art?->height ?? $ch) / ($layer['height'] * $area['height_mm']));
            abort_if($ppi < 72, 422, 'ppi');
        }
        $dw = max(1, (int) round($w * $layer['width']));
        $dh = max(1, (int) round($h * $layer['height']));
        $target = $this->canvas($dw, $dh);
        if ($layer['kind'] === 'text') {
            $fit = min($dw / $cw, $dh / $ch);
            $tw = max(1, (int) round($cw * $fit));
            $th = max(1, (int) round($ch * $fit));
        } else {
            $tw = $dw;
            $th = $dh;
        }
        imagecopyresampled($target, $source, (int) (($dw - $tw) / 2), (int) (($dh - $th) / 2),
            (int) round($sw * $crop['left']), (int) round($sh * $crop['top']), $tw, $th, $cw, $ch);
        unset($source);
        if ($layer['flipX'] ?? false) imageflip($target, IMG_FLIP_HORIZONTAL);
        if ($layer['flipY'] ?? false) imageflip($target, IMG_FLIP_VERTICAL);
        if ($layer['angle']) {
            $target = imagerotate($target, -$layer['angle'], imagecolorallocatealpha($target, 0, 0, 0, 127));
            imagesavealpha($target, true);
        }
        $x = (int) round($layer['x'] * $w - imagesx($target) / 2);
        $y = (int) round($layer['y'] * $h - imagesy($target) / 2);
        abort_if($x >= $w || $y >= $h || $x + imagesx($target) <= 0 || $y + imagesy($target) <= 0, 422, 'outside');
        imagealphablending($out, true);
        imagecopy($out, $target, $x, $y, 0, 0, imagesx($target), imagesy($target));
    }

    private function png(GdImage $im, array $area): string
    {
        ob_start();
        imagepng($im);
        $png = ob_get_clean();
        // pHYs stores pixels per metre independently on the two axes.
        $chunk = 'pHYs'.pack('NNC', round(imagesx($im) * 1000 / $area['width_mm']),
            round(imagesy($im) * 1000 / $area['height_mm']), 1);
        $data = pack('N', 9).$chunk.pack('N', crc32($chunk));
        $offset = strpos($png, 'pHYs');
        return $offset !== false ? substr_replace($png, $data, $offset - 4, 21) : substr_replace($png, $data, 33, 0);
    }

    /** What the buyer sees of a page with gallery art: small and marked, unlike the print file. */
    private function proof(GdImage $print): string
    {
        $scale = min(1, 1000 / max(imagesx($print), imagesy($print)));
        $small = $this->canvas(max(1, (int) round(imagesx($print) * $scale)), max(1, (int) round(imagesy($print) * $scale)));
        imagecopyresampled($small, $print, 0, 0, 0, 0, imagesx($small), imagesy($small), imagesx($print), imagesy($print));
        Watermark::apply($small);
        ob_start();
        imagepng($small);

        return ob_get_clean();
    }

    public function render(object $project, ?int $index = null, bool $originals = true, bool $checkStock = true): array
    {
        $snapshot = json_decode($project->snapshot, true, flags: JSON_THROW_ON_ERROR);
        $folder = EditorProjects::folder($project->id);
        $destination = "$folder/print/$project->revision".($originals ? '' : '/import');
        $disk = EditorProjects::disk();
        $brief = [];
        foreach ($snapshot['items'] as $i => $item) {
            if ($index !== null && $index !== $i) continue;
            $model = ProductModel::publishedRaw()->where('slug', $item['slug'] ?? null)->first();
            abort_unless($model && $model->raw_version === $item['version'] && $item['areas'], 422, 'model');
            $variant = $model->variants()->where('is_active', true)->where('selection_enabled', true)->find($item['variant']);
            abort_unless($variant && (!$checkStock || $variant->stock > $variant->reserved_stock), 409, 'stock');
            foreach ($item['pages'] as $j => $layers) {
                if (!$layers) continue;
                $area = $item['areas'][$j];
                $out = $this->canvas($area['pixel_width'], $area['pixel_height']);
                foreach ($layers as $layer) $this->draw($out, $layer, $folder, $area, $model->id, $originals);
                $disk->put("$destination/$i-$j.png", $this->png($out, $area));
                if ($originals && array_filter(array_column($layers, 'design'))) {
                    $disk->put("$destination/$i-$j.proof.png", $this->proof($out));
                }
                $brief[] = ['item' => $i, 'page' => $j, 'name' => $area['name'],
                    'width_cm' => $area['width_mm'] / 10, 'height_cm' => $area['height_mm'] / 10,
                    'layers' => array_map(fn ($layer) => [
                        'x_cm' => $layer['x'] * $area['width_mm'] / 10, 'y_cm' => $layer['y'] * $area['height_mm'] / 10,
                        'width_cm' => $layer['width'] * $area['width_mm'] / 10, 'height_cm' => $layer['height'] * $area['height_mm'] / 10,
                        'angle' => $layer['angle'],
                    ], $layers)];
                unset($out);
            }
        }
        abort_unless($brief, 422);
        $disk->put("$destination/brief.json", json_encode($brief, JSON_THROW_ON_ERROR));
        return $brief;
    }
}
