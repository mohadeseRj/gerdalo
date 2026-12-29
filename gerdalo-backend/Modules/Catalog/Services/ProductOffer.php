<?php
namespace Modules\Catalog\Services;
use App\Services\ContentLocale;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Category;
class ProductOffer {
    public static function visibleProducts() {
        return DB::table('products')->where('products.status', 'published')->where('products.is_visible', true)
            ->whereNotNull('products.published_at')->where('products.published_at', '<=', now())
            ->whereNull('products.deleted_at')
            ->where(function ($query) {
                $query->whereNotExists(fn ($q) => $q->selectRaw('1')->from('studio_work_products as studio')
                    ->whereColumn('studio.product_id', 'products.id'))->orWhereExists(fn ($q) => $q->selectRaw('1')->from('users as seller')
                    ->whereColumn('seller.id', 'products.designer_id')->where('seller.designer_status', 'approved')
                    ->where('seller.is_active', true)->whereNull('seller.deleted_at'));
            })
            ->where(fn ($query) => $query->whereNull('products.review_status')->orWhere('products.review_status', ProductReview::APPROVED))
            ->whereBetween('products.discount_percent', [0, 100]);
    }

    // Shared by listing, detail and future cart validation. Never persist this snapshot as inventory truth.
    public static function purchasableSql(string $variant, bool $inStock = true): string {
        $designer = "products.designer_id IS NULL OR EXISTS (
            SELECT 1 FROM users AS owner WHERE owner.id = products.designer_id AND owner.type IN ('customer', 'designer')
                AND owner.designer_status = 'approved' AND owner.is_active = 1 AND owner.deleted_at IS NULL
        )";

        $approved = ProductReview::APPROVED;

        $stock = self::stockSql($variant);
        $priced = "EXISTS (SELECT 1 FROM catalog_variants AS actual
            JOIN product_models AS base_model ON base_model.id = actual.product_model_id
            WHERE actual.id = COALESCE($variant.source_variant_id, $variant.id)
            AND (base_model.price_revision = 0 OR EXISTS (SELECT 1 FROM catalog_price_cards AS card
                WHERE card.product_id = products.id AND card.variant_id = $variant.id)))";
        return "products.status = 'published' AND products.is_visible = 1 AND products.published_at IS NOT NULL AND products.published_at <= CURRENT_TIMESTAMP AND products.discount_percent BETWEEN 0 AND 100 AND products.deleted_at IS NULL AND (products.review_status IS NULL OR products.review_status = '$approved') AND ($designer) AND $variant.is_active = 1 AND $variant.selection_enabled = 1".($inStock ? " AND $stock > 0" : '')." AND $priced";
    }

    public static function stockSql(string $variant): string
    {
        return "(CASE WHEN $variant.source_variant_id IS NULL THEN $variant.stock - $variant.reserved_stock ELSE COALESCE((
            SELECT CASE WHEN raw.raw_status IS NULL THEN $variant.stock - $variant.reserved_stock
                WHEN raw.raw_status = 'published' AND source.is_active = 1 AND source.selection_enabled = 1
                    AND EXISTS (SELECT 1 FROM catalog_categories cat WHERE cat.id = raw.category_id AND cat.is_active = 1)
                THEN source.stock - source.reserved_stock ELSE 0 END
            FROM catalog_variants AS source
            JOIN product_models AS raw ON raw.id = source.product_model_id
            WHERE source.id = $variant.source_variant_id
        ), 0) END)";
    }
    public static function visibleIn(ContentLocale $locale, bool $search = false) {
        $query = self::visibleProducts();
        $locale->join($query, 'product', 'products.id', 'pt');

        if ($search) {
            (new ContentLocale(\App\Models\Language::defaultCode()))->join($query, 'product', 'products.id', 'fallback');
            return $query->where(fn ($q) => $q->whereNotNull('pt.id')->orWhereNotNull('fallback.id'));
        }

        return $query->whereNotNull('pt.id');
    }

    public static function unitSql(string $variant): string
    {
        return "COALESCE((SELECT card.unit FROM catalog_price_cards card
            WHERE card.product_id = products.id AND card.variant_id = $variant.id), ".
            ListingPrice::withDesignerShareSql("$variant.price_toman").')';
    }

    public static function displayVariantSql(bool $deals): string
    {
        $default = "CASE WHEN choice.color_key = JSON_UNQUOTE(JSON_EXTRACT(products.ready_configuration, '$.cover_color')) THEN 0 ELSE 1 END";
        if (DB::getDriverName() === 'sqlite') {
            $default = "CASE WHEN choice.color_key = json_extract(products.ready_configuration, '$.cover_color') THEN 0 ELSE 1 END";
        }
        $order = "$default, choice.id";
        $filter = '';
        if ($deals) {
            $rate = ListingPrice::discountPercentSql('choice');
            $price = self::unitSql('choice');
            $order = ListingPrice::displayedPercentSql($price, $rate)." DESC, $order";
            $filter = ' AND '.self::purchasableSql('choice').' AND '.ListingPrice::discountSql($price, $rate).' > 0';
        }
        return "(SELECT choice.id FROM catalog_variants choice WHERE choice.product_model_id = products.product_model_id
            AND choice.is_active = 1 AND choice.selection_enabled = 1 $filter ORDER BY $order LIMIT 1)";
    }

    public static function query(\App\Services\ContentLocale $locale, bool $deals = false, bool $allVariants = false, ?int $variantId = null, bool $search = false) {
        $original = self::unitSql('displayed');
        $rate = ListingPrice::discountPercentSql('displayed');
        $final = ListingPrice::finalSql($original, $rate);
        $query = self::visibleIn($locale, $search)
            ->leftJoin('product_models as models', 'models.id', '=', 'products.product_model_id')
            ->leftJoin('catalog_categories as categories', function ($join) {
                $join->on('categories.id', '=', 'models.category_id');
                Category::constrainPublic($join, 'categories');
            })
            ->leftJoin('catalog_variants as displayed', function ($join) use ($allVariants, $variantId, $deals) {
                if ($allVariants || $variantId) {
                    $join->on('displayed.product_model_id', 'products.product_model_id')
                        ->where('displayed.is_active', true)->where('displayed.selection_enabled', true);
                    if ($variantId) $join->where('displayed.id', $variantId);
                } else {
                    $join->whereRaw('displayed.id = '.self::displayVariantSql($deals));
                }
            })
            ->select(['products.id', 'products.product_model_id',
                'models.category_id as related_category_id', 'models.product_type', 'displayed.price_toman as base_price_toman',
                'displayed.id as variant_id', 'displayed.color_key as color_key',
                'products.designer_share_toman'])
            ->selectRaw("$original AS original_price")
            ->selectRaw(ListingPrice::displayedPercentSql($original, $rate).' AS discount_percent')
            ->selectRaw("COALESCE((SELECT color_image.url FROM product_images color_image
                WHERE color_image.product_id = products.id AND color_image.color_key = displayed.color_key
                ORDER BY color_image.is_primary DESC, color_image.position, color_image.id LIMIT 1),
                NULLIF(products.main_image_url, ''), (
                SELECT images.url FROM product_images AS images WHERE images.product_id = products.id
                ORDER BY images.is_primary DESC, images.position, images.id LIMIT 1
            )) AS main_image_url")
            ->selectRaw("$final AS final_price")
            ->selectRaw('EXISTS (SELECT 1 FROM catalog_variants AS missing_price
                JOIN catalog_variants AS actual ON actual.id = COALESCE(missing_price.source_variant_id, missing_price.id)
                JOIN product_models AS source_model ON source_model.id = actual.product_model_id
                WHERE missing_price.product_model_id = models.id AND missing_price.selection_enabled = 1
                AND source_model.price_revision > 0 AND source_model.price_ready = 0) AS price_incomplete')
            ->selectRaw('EXISTS (SELECT 1 FROM catalog_variants v WHERE v.product_model_id = models.id AND '.self::purchasableSql('v').') AS is_purchasable');
        if ($allVariants || $variantId) {
            $query->selectRaw('CASE WHEN '.self::purchasableSql('displayed').' THEN 1 ELSE 0 END AS is_purchasable')
                ->selectRaw('displayed.id = '.self::displayVariantSql(false).' AS preferred');
        }
        $locale->join($query, 'category', 'categories.id', 'ct');

        $query->addSelect('ct.category_id', 'ct.name as category_name');
        if (!$search) return $query->addSelect('pt.name', 'pt.title', 'pt.description', 'pt.slug');
        foreach (['name', 'title', 'description', 'slug', 'locale'] as $field) {
            $query->selectRaw(ProductSearch::text($field)." AS $field");
        }
        return $query;
    }
    public static function present($row) {
        // The designer's income per unit is not public, nor the raw price it could be worked out from.
        unset($row->related_category_id, $row->designer_share_toman, $row->base_price_toman);
        $row->currency = 'TOMAN';
        $row->discount_percent = (int) $row->discount_percent;
        foreach (['original_price', 'final_price'] as $key) $row->$key = $row->$key === null ? null : (int) $row->$key;
        $row->price = $row->final_price;
        $row->discount_amount = $row->original_price === null ? null : $row->original_price - $row->final_price;
        $row->discount_percent = ListingPrice::displayedPercent($row->original_price ?? 0, $row->final_price ?? 0);
        $row->has_discount = $row->discount_amount !== null && $row->discount_amount > 0;
        $row->is_purchasable = (bool) $row->is_purchasable;
        $row->price_incomplete = (bool) $row->price_incomplete;
        return $row;
    }

    public static function presentCards(Collection $products, ContentLocale $locale): Collection
    {
        $colors = collect();
        $ids = $products->where('is_purchasable', true)->pluck('id');
        if ($ids->isNotEmpty()) {
            $query = DB::table('products')->join('catalog_variants as v', 'v.product_model_id', '=', 'products.product_model_id')
                ->whereIntegerInRaw('products.id', $ids->all())->whereRaw(self::purchasableSql('v'));
            $locale->join($query, 'variant', 'v.id', 'vt');
            (new ContentLocale('en'))->join($query, 'variant', 'v.id', 'en');
            $colors = $query->orderBy('v.id')->get(['products.id', 'vt.color as label', 'en.color as swatch'])
                ->filter(fn ($row) => trim((string) $row->label) !== '')
                ->groupBy('id');
        }

        return $products->map(function ($product) use ($colors, $locale) {
            $product->colors = $colors->get($product->id, collect())
                ->map(fn ($row) => ['label' => trim($row->label), 'swatch' => trim((string) $row->swatch) ?: trim($row->label)])
                ->unique('label')->values()->all();

            $language = isset($product->locale) ? new ContentLocale($product->locale) : $locale;
            return $language->present(self::present($product));
        });
    }

    public static function variants(int $productId, \App\Services\ContentLocale $locale, bool $withShare = false) {
        $original = 'COALESCE(card.unit, '.ListingPrice::withDesignerShareSql('v.price_toman').')';
        $rate = ListingPrice::discountPercentSql('v');
        $query = DB::table('catalog_variants as v')->join('products', 'products.product_model_id', '=', 'v.product_model_id')
            ->leftJoin('catalog_price_cards as card', fn ($join) => $join->on('card.variant_id', 'v.id')->on('card.product_id', 'products.id'))
            ->where('products.id', $productId)->where('v.selection_enabled', true)
            ->select('v.id','v.sku','v.color_key','v.is_active','v.price_toman as base_price_toman','products.designer_share_toman')
            ->selectRaw(self::stockSql('v').' AS stock')
            ->selectRaw("$original AS original_price")
            ->selectRaw('CASE WHEN card.unit IS NOT NULL THEN 1 ELSE 0 END AS price_ready')
            ->selectRaw(ListingPrice::finalSql($original, $rate).' AS unit_price')
            ->selectRaw('CASE WHEN '.self::purchasableSql('v').' THEN 1 ELSE 0 END AS is_purchasable')
            ->orderBy('v.id');
        $locale->join($query, 'variant', 'v.id', 'vt');
        $query->addSelect('vt.color', 'vt.size', 'vt.model');
        return $query->get()->map(function ($v) use ($locale, $withShare) {
                $v->is_purchasable = (bool) $v->is_purchasable; $v->is_active = (bool) $v->is_active;
                foreach (['stock','original_price','unit_price'] as $key) $v->$key = (int) $v->$key;
                if ($withShare) {
                    $v->base_price_toman = (int) $v->base_price_toman;
                    $v->designer_share_toman = $v->designer_share_toman === null ? null : (int) $v->designer_share_toman;
                } else unset($v->designer_share_toman, $v->base_price_toman);
                $v->price_ready = (bool) $v->price_ready;
                $v->discount_amount = $v->original_price - $v->unit_price;
                $v->discount_percent = ListingPrice::displayedPercent($v->original_price, $v->unit_price);
                return $locale->present($v);
            });
    }
}
