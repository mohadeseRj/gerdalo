<?php

namespace Modules\Users\Models;

use Illuminate\Database\Eloquent\Model;

final class MarketplaceAddress extends Model
{
    use \Illuminate\Database\Eloquent\SoftDeletes;

    protected $fillable = ['province_id', 'city_id', 'details', 'is_default'];

    protected $hidden = ['details'];

    protected $casts = ['details' => 'encrypted:array', 'is_default' => 'boolean', 'last_used_at' => 'datetime'];
}
