<?php

namespace Modules\Auth\Support;

use Illuminate\Support\Facades\Cache;

final class LocalSms implements SmsDelivery
{
    public function deliver(string $phone, string $code): bool
    {
        if (!app()->environment('local', 'testing')) {
            return false;
        }

        $lifetime = \App\Services\MarketplaceSettings::read()['values']['otp_lifetime'];
        return Cache::put('local-sms:'.hash('sha256', $phone), $code, $lifetime);
    }
}
