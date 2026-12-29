<?php

namespace Modules\Catalog\Services\Payment;

use Illuminate\Support\Facades\Cache;
use RuntimeException;

/**
 * A pretend bank for development and tests only; it moves no money. Its page lets the tester pick
 * the outcome. It refuses to work anywhere else, even if it were registered by mistake.
 */
final class TestGateway implements PaymentGateway
{
    /** The bank closes an untouched session after this long. */
    public const SESSION_MINUTES = 15;

    public const OUTCOMES = ['paid', 'failed', 'cancelled', 'unknown', 'mismatch'];

    public function __construct(private readonly string $key, private readonly string $nameFa, private readonly string $nameEn) {}

    public static function allowed(): bool
    {
        return app()->environment('local', 'testing');
    }

    public function name(string $locale): string
    {
        return $locale === 'en' ? $this->nameEn : $this->nameFa;
    }

    public function start(int $amountToman, string $token, string $returnUrl): array
    {
        $this->guard();
        Cache::put(self::key($token), ['amount' => $amountToman * 10, 'return' => $returnUrl, 'started' => now()->timestamp], now()->addDays(2));

        return ['url' => url("/api/v1/payments/test-gateway/$token"), 'ref' => strtoupper($this->key).'-'.substr($token, 0, 12)];
    }

    public function inquire(object $attempt): GatewayResult
    {
        $this->guard();
        $session = Cache::get(self::key($attempt->token));
        if (!$session) return new GatewayResult('unknown');
        $outcome = $session['outcome'] ?? null;

        return match ($outcome) {
            'paid' => new GatewayResult('paid', $session['amount'], 'IRR', 'T'.$session['started'].$attempt->id),
            'mismatch' => new GatewayResult('paid', $session['amount'] - 10000, 'IRR', 'T'.$session['started'].$attempt->id),
            'failed' => new GatewayResult('failed', error: 'declined'),
            'cancelled' => new GatewayResult('cancelled'),
            'unknown' => new GatewayResult('unknown'),
            default => now()->timestamp - $session['started'] >= self::SESSION_MINUTES * 60
                ? new GatewayResult('failed', error: 'session expired') : new GatewayResult('pending'),
        };
    }

    public static function session(string $token): ?array
    {
        return Cache::get(self::key($token));
    }

    /** What the tester did on the bank page; a paid session stays paid. */
    public static function answer(string $token, string $outcome): void
    {
        $session = self::session($token);
        if (!$session || in_array($session['outcome'] ?? null, ['paid', 'mismatch'], true)) return;
        Cache::put(self::key($token), ['outcome' => $outcome] + $session, now()->addDays(2));
    }

    private static function key(string $token): string
    {
        return "test-gateway:$token";
    }

    private function guard(): void
    {
        if (!self::allowed()) throw new RuntimeException('The test gateway only works in development.');
    }
}
