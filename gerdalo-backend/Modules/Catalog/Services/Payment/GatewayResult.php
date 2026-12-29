<?php

namespace Modules\Catalog\Services\Payment;

final class GatewayResult
{
    /** paid, failed and cancelled are final; pending means no answer yet, unknown that it cannot be told. */
    public function __construct(
        public readonly string $status,
        public readonly ?int $amount = null,
        /** IRR or IRT, as the gateway reports the amount. */
        public readonly string $unit = 'IRR',
        public readonly ?string $tracking = null,
        public readonly ?string $error = null,
    ) {}

    public function rials(): ?int
    {
        return $this->amount === null ? null : ($this->unit === 'IRT' ? $this->amount * 10 : $this->amount);
    }
}
