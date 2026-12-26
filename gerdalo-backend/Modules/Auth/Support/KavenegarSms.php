<?php

namespace Modules\Auth\Support;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

final class KavenegarSms implements SmsDelivery
{
    public function deliver(string $phone, string $code): bool
    {
        $apiKey = config('services.kavenegar.key');
        $template = config('services.kavenegar.login_template');
        if (blank($apiKey) || blank($template)) {
            return false;
        }

        try {
            $response = Http::acceptJson()->withoutRedirecting()->timeout(8)
                ->get("https://api.kavenegar.com/v1/{$apiKey}/verify/lookup.json", [
                    'receptor' => $phone,
                    'token' => $code,
                    'template' => $template,
                    'type' => 'sms',
                ]);
        } catch (ConnectionException) {
            return false;
        }

        if (! $response->successful() || (int) $response->json('return.status') !== 200
            || ! $response->json('entries.0.messageid')) {
            return false;
        }

        return true;
    }
}
