<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;

class Category extends Model
{
    protected $table = 'catalog_categories';
    protected $fillable = ['name', 'slug', 'is_active', 'position', 'version', 'published_at'];
    protected $casts = ['is_active' => 'boolean', 'position' => 'integer', 'version' => 'integer', 'published_at' => 'datetime'];
    public function translations() { return $this->hasMany(\App\Models\ContentTranslation::class,'category_id'); }

    public static function constrainPublic(\Illuminate\Database\Query\Builder $query, string $alias): void
    {
        $query->where("$alias.is_active", true);
        \App\Services\ContentLocale::allowUnscheduledOrDue($query, "$alias.published_at");
    }
}
