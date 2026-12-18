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

    public function variants()
    {
        return $this->hasMany(Variant::class);
    }
}
