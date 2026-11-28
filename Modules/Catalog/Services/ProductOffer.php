<?php
namespace Modules\Catalog\Services;
use Illuminate\Support\Facades\DB;
class ProductOffer {
    // Shared by listing, detail and future cart validation. Never persist this snapshot as inventory truth.
    public static function purchasableSql(string $variant): string {
        return "products.status = 'published' AND products.is_visible = 1 AND products.published_at IS NOT NULL AND products.published_at <= CURRENT_TIMESTAMP AND products.discount_percent BETWEEN 0 AND 100 AND $variant.is_active = 1 AND $variant.stock > 0";
    }
    public static function query(?\App\Services\ContentLocale $locale = null) {
        $prices = DB::table('catalog_variants')->select('product_model_id')
            ->selectRaw('MIN(price_toman) AS original_price')->where('is_active', true)->groupBy('product_model_id');
        $final = ListingPrice::finalSql();
        $query = DB::table('products')
            ->leftJoin('product_models as models', 'models.id', '=', 'products.product_model_id')
            ->leftJoin('catalog_categories as categories', 'categories.id', '=', 'models.category_id')
            ->leftJoinSub($prices, 'prices', 'prices.product_model_id', '=', 'models.id')
            ->select(['products.id', 'products.name', 'products.title', 'products.slug', 'products.main_image_url',
                'products.discount_percent', 'products.product_model_id', 'products.description', 'categories.id as category_id', 'categories.name as category_name',
                'models.product_type', 'prices.original_price'])
            ->selectRaw("$final AS final_price")
            ->selectRaw('EXISTS (SELECT 1 FROM catalog_variants v WHERE v.product_model_id = models.id AND '.self::purchasableSql('v').') AS is_purchasable')
            ->where('products.status', 'published')->where('products.is_visible', true)
            ->whereNotNull('products.published_at')->where('products.published_at', '<=', now())
            ->whereBetween('products.discount_percent', [0, 100]);
        if ($locale) {
            $locale->join($query,'product','products.id','pt');
            $locale->join($query,'category','categories.id','ct');
            $locale->select($query,'pt',['name'=>['products.name','name'],'title'=>['products.title','title'],'description'=>['products.description','description'],'slug'=>['products.slug','slug']]);
            $locale->select($query,'ct',['name'=>['categories.name','category_name']]);
            $query->selectRaw('COALESCE(ptd.slug, products.slug) AS default_slug');
        }
        return $query;
    }
    public static function present($row) {
        $row->currency = 'TOMAN';
        foreach (['original_price', 'final_price'] as $key) $row->$key = $row->$key === null ? null : (int) $row->$key;
        $row->price = $row->final_price;
        $row->discount_amount = $row->original_price === null ? null : $row->original_price - $row->final_price;
        $row->has_discount = $row->discount_amount !== null && $row->discount_amount > 0;
        $row->is_purchasable = (bool) $row->is_purchasable;
        return $row;
    }
    public static function variants(int $productId, ?\App\Services\ContentLocale $locale = null) {
        $query = DB::table('catalog_variants as v')->join('products', 'products.product_model_id', '=', 'v.product_model_id')
            ->where('products.id', $productId)->select('v.id','v.sku','v.color','v.size','v.model','v.stock','v.is_active','v.price_toman as original_price')
            ->selectRaw(ListingPrice::finalSql('v.price_toman').' AS unit_price')
            ->selectRaw('CASE WHEN '.self::purchasableSql('v').' THEN 1 ELSE 0 END AS is_purchasable')
            ->orderBy('v.id');
        if ($locale) {
            $locale->join($query,'variant','v.id','vt');
            $locale->select($query,'vt',['color'=>['v.color','color'],'size'=>['v.size','size'],'model'=>['v.model','model']]);
        }
        return $query->get()->map(function ($v) use ($locale) {
                $v->is_purchasable = (bool) $v->is_purchasable; $v->is_active = (bool) $v->is_active;
                foreach (['stock','original_price','unit_price'] as $key) $v->$key = (int) $v->$key;
                return $locale ? $locale->present($v) : $v;
            });
    }
}
