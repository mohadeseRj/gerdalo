<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Design extends Model
{
    protected $fillable = ['designer_id', 'product_type'];

    public function versions(): HasMany
    {
        return $this->hasMany(DesignVersion::class);
    }
}
