<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;

class ProductModel extends Model
{
    protected $fillable = ['category_id', 'name', 'slug', 'product_type'];

    public function variants()
    {
        return $this->hasMany(Variant::class);
    }
}
