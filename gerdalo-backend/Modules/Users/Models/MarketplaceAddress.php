<?php

namespace Modules\Users\Models;

use Illuminate\Database\Eloquent\Model;

final class MarketplaceAddress extends Model
{
    protected $fillable = ['province_id', 'city_id', 'details'];

    protected $hidden = ['details'];

    protected $casts = ['details' => 'encrypted:array'];
}
