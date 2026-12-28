<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;

/** Turns one chosen combination into a price engine row; shared by the public quote and the cart. */
final class OrderRows
{
    public function __construct(private readonly PriceTables $tables) {}

    /**
     * @param list<int>|null $areas chosen print areas; null keeps the product's own default
     * @param list<int> $designs gallery design versions placed by the buyer
     * @return array<string, mixed>|null null when an area or a design can no longer be used
     */
    public function row(ProductModel $model, Variant $source, ?object $product, int $quantity, ?array $areas = null, array $designs = []): ?array
    {
        $row = $this->tables->row($model, $source, $this->tables->current($model), $quantity,
            $product?->design_version_id ? $product->design_factor : null, $product?->design_version_id);
        if ($product?->design_version_id) {
            $row['designs'][$product->design_version_id]['partners'] = StudioPublishing::productShares($product->id);
        }
        if ($areas !== null) {
            $row['print'] = [];
            foreach (array_unique($areas) as $area) {
                $detail = $model->raw_settings['area_details'][$area] ?? null;
                if ($detail === null) return null;
                $row['print'][$area] = $detail['fee_toman'] ?? 0;
            }
        }
        foreach (array_unique($designs) as $id) {
            if (isset($row['designs'][$id])) continue;
            $art = ProductOffer::visibleProducts()->where('design_version_id', $id)
                ->whereExists(fn ($q) => $q->selectRaw('1')->from('designer_product_models')
                    ->whereColumn('product_id', 'products.id')->where('product_model_id', $model->id))->first();
            if (!$art) return null;
            $studio = DB::table('studio_work_products')->where('product_id', $art->id)->first();
            if ($studio && !$studio->customizable) return null;
            $row['designs'][$id] = ['factor' => $art->design_factor, 'partners' => StudioPublishing::productShares($art->id)];
        }

        return $row;
    }

    /** The running discount of a ready product combination; null when it cannot be bought. */
    public static function discount(int $productId, int $variantId, bool $stock = true): ?int
    {
        $found = ProductOffer::visibleProducts()->where('products.id', $productId)
            ->join('catalog_variants as v', 'v.product_model_id', 'products.product_model_id')
            ->where('v.id', $variantId)->whereRaw(ProductOffer::purchasableSql('v', $stock))
            ->selectRaw(ListingPrice::discountPercentSql('v').' AS active_discount')->first();

        return $found ? (int) $found->active_discount : null;
    }
}
