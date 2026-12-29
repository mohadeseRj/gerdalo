<?php

namespace Modules\Users\Models;

use Illuminate\Database\Eloquent\Model;

final class Order extends Model
{
    protected $casts = [
        'total_toman' => 'integer', 'amounts' => 'array', 'reserved_until' => 'datetime', 'paid_at' => 'datetime',
        'manual' => 'boolean', 'stock_held' => 'boolean',
        // Holds the recipient and address, which are encrypted like the address book.
        'snapshot' => 'encrypted:array',
    ];
}
