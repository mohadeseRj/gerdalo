<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Builder;

class ProductModel extends Model
{
    protected $fillable = ['category_id', 'name', 'slug', 'product_type'];
    protected $casts = ['raw_settings' => 'array', 'raw_version' => 'integer'];

    public function scopeAvailableToStudio(Builder $query): Builder
    {
        return $query->where('studio_generated', false)
            ->where(fn (Builder $models) => $models->whereNull('raw_status')->orWhere('raw_status', 'published'));
    }

    public function scopePublishedRaw(Builder $query): Builder
    {
        return $query->where('raw_status', 'published')->whereExists(function ($category) {
            $category->selectRaw('1')->from('catalog_categories')->whereColumn('catalog_categories.id', 'product_models.category_id')
                ->where('is_active', true);
        });
    }

    public function variants()
    {
        return $this->hasMany(Variant::class);
    }

    public function affectedProducts(): int
    {
        return Product::query()->where(function ($query) {
            $query->where('product_model_id', $this->id)
                ->orWhereHas('selectedModels', fn ($models) => $models->whereKey($this->id))
                ->orWhereHas('productModel.variants', fn ($variants) => $variants->whereIn('source_variant_id', $this->variants()->select('id')));
        })->count();
    }
}
