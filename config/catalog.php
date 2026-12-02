<?php

return [
    'products' => [
        'description_max_chars' => (int) env('CATALOG_PRODUCT_DESCRIPTION_MAX_CHARS', 20000),
    ],
    'images' => [
        'disk' => env('CATALOG_IMAGE_DISK', 'public'),
        'max_kb' => (int) env('CATALOG_IMAGE_MAX_KB', 5120),
        'max_width' => (int) env('CATALOG_IMAGE_MAX_WIDTH', 6000),
        'max_height' => (int) env('CATALOG_IMAGE_MAX_HEIGHT', 6000),
        'thumbnail_width' => (int) env('CATALOG_IMAGE_THUMBNAIL_WIDTH', 640),
        'thumbnail_quality' => (int) env('CATALOG_IMAGE_THUMBNAIL_QUALITY', 82),
    ],
];
