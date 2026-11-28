<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;

class Category extends Model
{
    protected $table = 'catalog_categories';
    protected $fillable = ['name', 'slug', 'is_active', 'position'];
    protected $casts = ['is_active' => 'boolean', 'position' => 'integer'];
    public function translations() { return $this->hasMany(\App\Models\ContentTranslation::class,'category_id'); }
}
