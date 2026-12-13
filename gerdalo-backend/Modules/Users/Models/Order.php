<?php

namespace Modules\Users\Models;

use Illuminate\Database\Eloquent\Model;

final class Order extends Model
{
    protected $casts = ['total_toman' => 'integer'];
}
