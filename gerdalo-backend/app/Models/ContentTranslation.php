<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class ContentTranslation extends Model {
    protected static function booted(): void
    {
        static::updated(\App\Services\LocalizedRedirect::changed(...));
    }

    public $timestamps = false;
    protected $guarded = ['id'];
    protected $casts = ['published_at' => 'datetime'];
    public function language() { return $this->belongsTo(Language::class,'locale','code'); }
    public function product() { return $this->belongsTo(\Modules\Catalog\Models\Product::class); }
    public function category() { return $this->belongsTo(\Modules\Catalog\Models\Category::class); }
    public function variant() { return $this->belongsTo(\Modules\Catalog\Models\Variant::class); }
    public function image() { return $this->belongsTo(\Modules\Catalog\Models\ProductImage::class); }
    public function collection() { return $this->belongsTo(\Modules\Catalog\Models\CatalogCollection::class); }
    public function tag() { return $this->belongsTo(\Modules\Catalog\Models\CatalogTag::class); }
    // Owners are enforced by foreign keys and a single-owner CHECK/trigger, including direct SQL writes.
}
