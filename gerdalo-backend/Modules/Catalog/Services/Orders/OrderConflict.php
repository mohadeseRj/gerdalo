<?php

namespace Modules\Catalog\Services\Orders;

use RuntimeException;

/** Somebody else acted first; the caller is told the order's status as it is now. */
final class OrderConflict extends RuntimeException
{
    public function __construct(public readonly string $status)
    {
        parent::__construct('The order has changed.');
    }
}
