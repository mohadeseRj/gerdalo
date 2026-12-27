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
    public static function discountSql(string $price = 'prices.original_price', ?string $rate = null): string
    {
        $numerator = '('.$price.' * '.($rate ?? self::discountPercentSql()).' + 50)';
        return DB::getDriverName() === 'sqlite'
            ? "($numerator / 100)"
            : "($numerator DIV 100)";
    }

    public static function discountPercentSql(?string $variant = null): string
    {
        $now = DB::getPdo()->quote(now()->format('Y-m-d H:i:s'));
        $legacy = "(CASE WHEN (products.discount_starts_at IS NULL OR products.discount_starts_at <= $now)
            AND (products.discount_ends_at IS NULL OR products.discount_ends_at > $now)
            THEN products.discount_percent ELSE 0 END)";
        return $variant === null ? $legacy : 'COALESCE('.DiscountRules::activePercent($variant).", $legacy)";
    }

    public static function displayedPercent(int $original, int $final): int
    {
        return $original > 0 ? intdiv(($original - $final) * 100, $original) : 0;
    }

    public static function displayedPercentSql(string $price, string $rate): string
    {
        $amount = self::discountSql($price, $rate);
        $operator = DB::getDriverName() === 'sqlite' ? '/' : 'DIV';
        return "COALESCE((($amount * 100) $operator NULLIF($price, 0)), 0)";
    }

    public static function finalToman(int $base, int $share, int $percent): int
    {
        $total = $base + $share;

        return $total - intdiv($total * $percent + 50, 100);
    }

    public static function finalSql(string $price = 'prices.original_price', ?string $rate = null): string
    {
        return '('.$price.' - '.self::discountSql($price, $rate).')';
    }
}
