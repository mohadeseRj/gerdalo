<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;

class DesignerProductType extends Model
{
    public const MAX_BYTES = 25 * 1024 * 1024;
    public const DEFAULT_PIXELS = 12000000;
    public const MAX_PIXELS = 24000000;
    public const MAX_PRICE = 9007199254740991;
    public const FIELDS = ['min_width', 'min_height', 'max_pixels', 'max_bytes', 'share_min_toman', 'share_max_toman'];

    protected $primaryKey = 'product_type';
    protected $keyType = 'string';
    public $incrementing = false;
    public $timestamps = false;
    protected $fillable = self::FIELDS;
}
