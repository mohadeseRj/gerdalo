<?php

namespace App\Exceptions;

use RuntimeException;

/** A refusal the frontend tells apart by its code; the code reaches the browser with debugging off too. */
final class CodedError extends RuntimeException
{
    public function __construct(public readonly string $reason, public readonly int $status = 409)
    {
        parent::__construct($reason);
    }
}
