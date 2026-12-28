<?php

namespace Modules\Catalog\Services;

use RuntimeException;

/** A refused cart action; the code tells the shop which message to show. */
final class CartError extends RuntimeException
{
    public function __construct(public readonly string $reason, public readonly int $status = 409, public readonly array $data = [])
    {
        parent::__construct($reason);
    }
}
