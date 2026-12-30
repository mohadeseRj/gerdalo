<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;

class Variant extends Model
{
    protected $table = 'catalog_variants';
    protected $fillable = ['product_model_id', 'sku', 'price_toman', 'stock', 'is_active', 'color', 'size', 'model'];

    public function productModel()
    {
        return $this->belongsTo(ProductModel::class);
    }
    protected $casts = ['is_active' => 'boolean', 'selection_enabled' => 'boolean', 'price_toman'=>'integer', 'stock'=>'integer', 'version'=>'integer'];

    protected static function booted(): void
    {
        static::saved(function (Variant $variant) {
            if (!$variant->is_active || $variant->source_variant_id || !$variant->wasChanged('stock')) return;
            $low = (int) \App\Services\MarketplaceSettings::read()['values']['low_stock'];
            if ($variant->stock > $low || $variant->getOriginal('stock') <= $low) return;
            \Illuminate\Support\Facades\DB::afterCommit(fn () => rescue(fn () =>
                \Modules\Users\Notifications\NoticePublisher::admins('admin_low_stock', ['variant' => $variant->id])));
        });
        static::saving(function (Variant $variant) {
            if ($variant->stock < (int) $variant->reserved_stock) {
                throw \Illuminate\Validation\ValidationException::withMessages(['stock' => 'موجودی از تعداد رزروشده کمتر است.']);
            }
            foreach (['price_toman', 'stock'] as $field) {
                $value = $variant->getAttributes()[$field] ?? null;
                if (!is_int($value) || $value < 0 || $value > ($field === 'stock' ? 2147483647 : 9007199254740991)) {
                    throw new \InvalidArgumentException($field.' must be a non-negative integer within range.');
                }
            }
        });
    }
    public function translations() { return $this->hasMany(\App\Models\ContentTranslation::class,'variant_id'); }
}
