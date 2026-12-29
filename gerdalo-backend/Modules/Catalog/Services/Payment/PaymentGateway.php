<?php

namespace Modules\Catalog\Services\Payment;

/** One bank gateway (D-18). Adapters convert toman to their own unit and read their keys from config. */
interface PaymentGateway
{
    public function name(string $locale): string;

    /**
     * Opens a payment session.
     *
     * @return array{url: string, ref: string}
     */
    public function start(int $amountToman, string $token, string $returnUrl): array;

    /** Asks the gateway itself for the result; nothing sent back through the browser is trusted. */
    public function inquire(object $attempt): GatewayResult;
}
