<?php
namespace Modules\Catalog\Models;
use Illuminate\Database\Eloquent\Model;
use App\Models\ContentTranslation;
class Product extends Model {
    protected $guarded = ['id'];
    protected $casts = ['published_at'=>'datetime','is_visible'=>'boolean','base_price_toman'=>'integer','discount_percent'=>'integer','version'=>'integer'];
    public function translations() { return $this->hasMany(ContentTranslation::class,'product_id'); }
}
