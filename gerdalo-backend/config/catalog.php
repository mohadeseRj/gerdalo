<?php

return [
    'taxonomies' => [
        // All of a designer's collections, drafts included; the active limit is the `collection_limit` setting.
        'designer_collections' => (int) env('CATALOG_DESIGNER_MAX_COLLECTIONS', 200),
        'designer_tags' => (int) env('CATALOG_DESIGNER_MAX_TAGS', 100),
        'collection_products' => (int) env('CATALOG_COLLECTION_MAX_PRODUCTS', 200),
    ],
    'products' => [
        'description_max_chars' => (int) env('CATALOG_PRODUCT_DESCRIPTION_MAX_CHARS', 20000),
    ],
    'raw_models' => [
        'photo_max_kb' => 5120,
        'print_file_max_kb' => (int) env('CATALOG_PRINT_FILE_MAX_KB', 51200),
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
