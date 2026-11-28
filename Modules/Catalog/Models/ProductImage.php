<?php
namespace Modules\Catalog\Models;
use Illuminate\Database\Eloquent\Model;
class ProductImage extends Model{protected $guarded=['id'];protected $casts=['is_primary'=>'boolean','position'=>'integer','size_bytes'=>'integer','width'=>'integer','height'=>'integer'];public function translations(){return $this->hasMany(\App\Models\ContentTranslation::class,'image_id');}}
