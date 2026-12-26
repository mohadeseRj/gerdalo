<?php

namespace Modules\Auth\Support;

interface SmsDelivery
{
    public function deliver(string $phone, string $code): bool;
}
