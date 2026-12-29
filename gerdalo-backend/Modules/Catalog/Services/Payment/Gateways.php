<?php

namespace Modules\Catalog\Services\Payment;

use Illuminate\Support\Facades\DB;
use Modules\Users\Notifications\NoticePublisher;

/**
 * The installed gateways and what the panel chose for them. A real adapter is added with register(),
 * with its keys in config/services.php from the server environment.
 */
final class Gateways
{
    /** This many errors in a row warn the admins (F-390). */
    public const WARN_AFTER = 3;

    /** @var array<string, PaymentGateway> */
    private array $drivers = [];

    public function __construct()
    {
        if (TestGateway::allowed()) {
            $this->register('test', new TestGateway('test', 'درگاه آزمایشی', 'Test gateway'));
            $this->register('test2', new TestGateway('test2', 'درگاه آزمایشی دوم', 'Second test gateway'));
        }
    }

    public function register(string $key, PaymentGateway $gateway): void
    {
        $this->drivers[$key] = $gateway;
    }

    public function driver(string $key): ?PaymentGateway
    {
        return $this->drivers[$key] ?? null;
    }

    /** Every installed gateway with its setting, in the panel's order. The first one starts active. */
    public function all(): array
    {
        $rows = DB::table('payment_gateways')->get()->keyBy('key');
        $position = $rows->max('position') ?? 0;
        foreach (array_keys($this->drivers) as $key) {
            if ($rows->has($key)) continue;
            DB::table('payment_gateways')->insertOrIgnore(['key' => $key, 'is_active' => $rows->isEmpty(), 'position' => ++$position]);
            $rows = DB::table('payment_gateways')->get()->keyBy('key');
        }

        return $rows->filter(fn ($row) => isset($this->drivers[$row->key]))->sortBy([['position', 'asc'], ['key', 'asc']])->values()->all();
    }

    /** @return list<array{key: string, name: string}> */
    public function active(string $locale): array
    {
        return array_values(array_map(
            fn ($row) => ['key' => $row->key, 'name' => $this->drivers[$row->key]->name($locale)],
            array_filter($this->all(), fn ($row) => $row->is_active),
        ));
    }

    public function failed(string $key, string $error): void
    {
        DB::table('payment_gateways')->where('key', $key)->increment('failures', 1, [
            'last_error' => mb_substr($error, 0, 500), 'last_error_at' => now(),
        ]);
        if ((int) DB::table('payment_gateways')->where('key', $key)->value('failures') === self::WARN_AFTER) {
            rescue(fn () => NoticePublisher::admins('admin_gateway_error'));
        }
    }

    public function worked(string $key): void
    {
        DB::table('payment_gateways')->where('key', $key)->where('failures', '>', 0)->update(['failures' => 0]);
    }
}
