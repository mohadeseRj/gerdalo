<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\Product;

final class DiscountRules
{
    public static function lock(): void
    {
        DB::table('catalog_discount_lock')->where('id', 1)->lockForUpdate()->first();
    }

    public static function matches(string $rule, string $variant): string
    {
        $category = '(SELECT category_id FROM product_models WHERE id = products.product_model_id)';
        $color = "COALESCE($variant.color_key, (SELECT source.color_key FROM catalog_variants source WHERE source.id = $variant.source_variant_id))";
        return "(($rule.scope = 'product' AND $rule.target = products.id)
            OR ($rule.scope = 'category' AND $rule.target = $category)
            OR ($rule.scope = 'color' AND ($rule.target = $color OR ($color IS NULL AND
                ($rule.target = $variant.color OR EXISTS (SELECT 1 FROM catalog_variant_options opt
                    WHERE opt.kind = 'color' AND opt.key = $rule.target AND $variant.color IN (opt.label_fa, opt.label_en)))))))";
    }

    public static function activePercent(string $variant): string
    {
        $now = DB::getPdo()->quote(now()->format('Y-m-d H:i:s'));
        return '(SELECT d.percent FROM catalog_discount_rules d WHERE '.self::matches('d', $variant).
            " AND d.starts_at <= $now AND d.ends_at > $now ORDER BY d.id LIMIT 1)";
    }

    public static function assertCompatible(?Product $product = null): void
    {
        $query = DB::table('products')->join('catalog_variants as v', 'v.product_model_id', 'products.product_model_id')
            ->join('catalog_discount_rules as d', fn ($join) => $join->whereRaw(self::matches('d', 'v')))
            ->whereNull('products.deleted_at')->where('v.selection_enabled', true)->where('v.is_active', true)
            ->where('d.ends_at', '>', now());
        if ($product) $query->where('products.id', $product->id);
        $legacy = (clone $query)->where('products.discount_percent', '>', 0)
            ->whereRaw('(products.discount_starts_at IS NULL OR products.discount_starts_at < d.ends_at)')
            ->whereRaw('(products.discount_ends_at IS NULL OR products.discount_ends_at > d.starts_at)')->exists();
        $overlap = (clone $query)->join('catalog_discount_rules as other', function ($join) {
            $join->whereRaw(self::matches('other', 'v'))->whereColumn('other.id', '>', 'd.id')
                ->whereColumn('other.starts_at', '<', 'd.ends_at')->whereColumn('other.ends_at', '>', 'd.starts_at');
        })->exists();
        if ($legacy || $overlap) {
            throw ValidationException::withMessages(['discount_percent' => 'برای این ترکیب در بازهٔ انتخابی تخفیف دیگری ثبت شده است.']);
        }
    }

    public static function invalidate(): void
    {
        DB::afterCommit(fn () => \Illuminate\Support\Facades\Cache::forever('homepage:generation', (string) \Illuminate\Support\Str::uuid()));
    }
}
