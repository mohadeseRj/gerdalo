<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class MarketplaceSettings
{
    public const DEFAULTS = [
        'otp_length' => 6,
        'otp_lifetime' => 300,
        'otp_resend' => 60,
        'otp_attempts' => 5,
        'otp_send_ip' => 10,
        'otp_verify_ip' => 20,
        'otp_messages_fa' => [],
        'otp_messages_en' => [],
        'reservation_minutes' => 30,
        'collection_limit' => 20,
        'low_stock' => 5,
        'cancellation_type' => 'fixed',
        'cancellation_amount' => 0,
        'revision_days' => 7,
        'delivery_days' => 10,
        'release_days' => 15,
        'response_hours' => 24,
        'design_review_days' => 2,
        'designer_min' => '0',
        'designer_max' => '3',
        'production_min' => '0.7',
        'production_max' => '2',
        'print_mb' => 20,
        'minimum_ppi' => 72,
        'warning_ppi' => 150,
        'minimum_payout' => null,
        'designer_fee' => null,
        'tax_rate' => null,
        'gateway_rate' => null,
        'stop_share_percent' => null,
        'stop_bulk_count' => null,
        'stop_multiplier' => null,
        'stop_days' => null,
        'weekly_days_off' => [5], // ISO weekday numbers, Monday = 1
        'holidays' => [],
    ];

    public static function read(bool $lock = false): array
    {
        $row = DB::table('marketplace_settings')->when($lock, fn ($q) => $q->lockForUpdate())->where('id', 1)->firstOrFail();

        return [
            'version' => (int) $row->version,
            'values' => json_decode($row->values, true, flags: JSON_THROW_ON_ERROR) + self::DEFAULTS,
        ];
    }

    public static function addWorkingDays(CarbonImmutable $start, int $days, ?array $values = null): CarbonImmutable
    {
        if ($days < 0) {
            throw new \InvalidArgumentException('Days must be non-negative.');
        }
        $values ??= self::read()['values'];
        $holidays = array_flip($values['holidays']);
        $weekly = array_flip($values['weekly_days_off']);
        $date = $start->setTimezone('Asia/Tehran');
        while ($days > 0) {
            $date = $date->addDay();
            if (!isset($weekly[$date->dayOfWeekIso]) && !isset($holidays[$date->toDateString()])) {
                $days--;
            }
        }

        return $date->setTimezone($start->timezone);
    }
}
