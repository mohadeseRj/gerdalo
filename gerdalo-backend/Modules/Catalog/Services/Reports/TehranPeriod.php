<?php

namespace Modules\Catalog\Services\Reports;

use Carbon\CarbonImmutable;

/** A range of whole days in Tehran, with its bounds in the zone times are stored in. */
final class TehranPeriod
{
    private const ZONE = 'Asia/Tehran';

    private function __construct(public readonly CarbonImmutable $first, public readonly CarbonImmutable $last) {}

    public static function between(string $from, string $to): self
    {
        return new self(CarbonImmutable::parse($from, self::ZONE)->startOfDay(), CarbonImmutable::parse($to, self::ZONE)->startOfDay());
    }

    public static function today(): self
    {
        $day = CarbonImmutable::now(self::ZONE)->startOfDay();

        return new self($day, $day);
    }

    /** The current month of the Iranian calendar, up to today. */
    public static function month(): self
    {
        $day = CarbonImmutable::now(self::ZONE)->startOfDay();
        $calendar = \IntlCalendar::createInstance(self::ZONE, 'fa_IR@calendar=persian');
        $calendar->setTime($day->getTimestampMs());

        return new self($day->subDays($calendar->get(\IntlCalendar::FIELD_DAY_OF_MONTH) - 1), $day);
    }

    /** @return array{string, string} for a "from <= time < until" test on a stored time */
    public function bounds(): array
    {
        $stored = fn (CarbonImmutable $time) => $time->setTimezone(config('app.timezone'))->toDateTimeString();

        return [$stored($this->first), $stored($this->last->addDay())];
    }

    /** @return array{string, string} first and last day, for date columns */
    public function days(): array
    {
        return [$this->first->toDateString(), $this->last->toDateString()];
    }

    /** The Tehran day of a stored time. */
    public static function day(string $stored): string
    {
        return CarbonImmutable::parse($stored, config('app.timezone'))->setTimezone(self::ZONE)->toDateString();
    }

    public function has(?string $stored): bool
    {
        if (!$stored) return false;
        [$from, $until] = $this->bounds();
        $time = CarbonImmutable::parse($stored, config('app.timezone'))->toDateTimeString();

        return $time >= $from && $time < $until;
    }
}
