<?php

namespace Modules\Catalog\Models;

use App\Services\ContentLocale;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

class Category extends Model
{
    protected $table = 'catalog_categories';
    protected $fillable = ['name', 'slug', 'is_active', 'position', 'version', 'published_at', 'parent_id', 'model_defaults'];
    protected $casts = ['is_active' => 'boolean', 'position' => 'integer', 'version' => 'integer', 'published_at' => 'datetime', 'model_defaults' => 'array'];
    public function translations() { return $this->hasMany(\App\Models\ContentTranslation::class,'category_id'); }

    public static function constrainPublic(\Illuminate\Database\Query\Builder $query, string $alias): void
    {
        $query->where("$alias.is_active", true);
        \App\Services\ContentLocale::allowUnscheduledOrDue($query, "$alias.published_at");
    }

    public static function publicQuery(ContentLocale $locale): Builder
    {
        $query = DB::table('catalog_categories as c');
        self::constrainPublic($query, 'c');
        $locale->join($query, 'category', 'c.id', 'ct');

        return $query->whereNotNull('ct.id');
    }
}
