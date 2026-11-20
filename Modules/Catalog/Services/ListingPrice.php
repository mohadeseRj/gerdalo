<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;

class ListingPrice
{
    // Integer arithmetic: round only the discount amount, half up.
    public static function discountSql(): string
    {
        $numerator = '(prices.original_price * products.discount_percent + 50)';
        return DB::getDriverName() === 'sqlite'
            ? "($numerator / 100)"
            : "FLOOR($numerator / 100)";
    }

    public static function finalSql(): string
    {
        return '(prices.original_price - '.self::discountSql().')';
    }
}
