<?php

namespace Modules\Catalog\Services;

use GdImage;

final class Watermark
{
    /** A faint, repeated site name over a public image. */
    public static function apply(GdImage $image): void
    {
        $mark = imagecreatetruecolor(68, 18);
        imagealphablending($mark, false);
        imagefill($mark, 0, 0, imagecolorallocatealpha($mark, 0, 0, 0, 127));
        imagestring($mark, 5, 3, 2, 'gerdalo', imagecolorallocatealpha($mark, 0, 0, 0, 100));
        imagestring($mark, 5, 2, 1, 'gerdalo', imagecolorallocatealpha($mark, 255, 255, 255, 92));
        imagealphablending($image, true);
        imagesavealpha($image, true);
        $width = max(34, intdiv(imagesx($image), 4));
        $height = intdiv($width * 18, 68);
        for ($y = $height, $row = 0; $y < imagesy($image); $y += $height * 4, $row++) {
            for ($x = $row % 2 ? intdiv($width, 2) : 0; $x < imagesx($image); $x += intdiv($width * 3, 2)) {
                imagecopyresampled($image, $mark, $x, $y, 0, 0, $width, $height, 68, 18);
            }
        }
    }
}
