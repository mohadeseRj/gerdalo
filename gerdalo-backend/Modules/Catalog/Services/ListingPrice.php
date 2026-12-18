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
        $numerator = '('.$price.' * '.self::discountPercentSql().' + 50)';
        return DB::getDriverName() === 'sqlite'
            ? "($numerator / 100)"
            : "FLOOR($numerator / 100)";
    }

    public static function discountPercentSql(): string
    {
        return "(CASE WHEN (products.discount_starts_at IS NULL OR products.discount_starts_at <= CURRENT_TIMESTAMP)
            AND (products.discount_ends_at IS NULL OR products.discount_ends_at > CURRENT_TIMESTAMP)
            THEN products.discount_percent ELSE 0 END)";
    }

    public static function finalToman(int $base, int $share, int $percent): int
    {
        $total = $base + $share;

        return $total - intdiv($total * $percent + 50, 100);
    }

    public static function finalSql(string $price = 'prices.original_price'): string
    {
        return '('.$price.' - '.self::discountSql($price).')';
    }
}
