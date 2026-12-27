<?php
namespace Modules\Catalog\Models;
use App\Models\ContentTranslation;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\Catalog\Models\Concerns\BelongsToDesigner;
class Product extends Model {
    use BelongsToDesigner, SoftDeletes;
    protected $guarded = ['id'];
    protected $casts = ['published_at'=>'datetime','is_visible'=>'boolean','base_price_toman'=>'integer','discount_percent'=>'integer','version'=>'integer',
        'design_factor' => 'integer', 'designer_share_toman' => 'integer', 'review_submitted_at' => 'datetime', 'reviewed_at' => 'datetime',
        'ready_configuration' => 'array', 'discount_starts_at' => 'datetime', 'discount_ends_at' => 'datetime'];
    public function translations() { return $this->hasMany(ContentTranslation::class,'product_id'); }
    public function productModel() { return $this->belongsTo(ProductModel::class); }
    public function designVersion() { return $this->belongsTo(DesignVersion::class); }
    public function designer() { return $this->belongsTo(\Modules\Users\Models\User::class)->withTrashed(); }
    public function selectedModels() { return $this->belongsToMany(ProductModel::class, 'designer_product_models'); }
}
