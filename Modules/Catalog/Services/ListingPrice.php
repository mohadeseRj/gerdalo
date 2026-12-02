<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;

class ListingPrice
{
    public static function withDesignerShareSql(string $base): string
    {
        return "($base + COALESCE(products.designer_share_toman, 0))";
    }

    // Integer arithmetic: round only the discount amount, half up.
    public static function discountSql(string $price = 'prices.original_price'): string
    {
        $numerator = "($price * products.discount_percent + 50)";
        return DB::getDriverName() === 'sqlite'
            ? "($numerator / 100)"
            : "FLOOR($numerator / 100)";
    }

    public static function finalSql(string $price = 'prices.original_price'): string
    {
        return '('.$price.' - '.self::discountSql($price).')';
    }
}
