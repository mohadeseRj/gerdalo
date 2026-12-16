<?php

namespace Modules\Catalog\Services;

final class CatalogFilterNumber
{
    public static function parse(mixed $value): ?string
    {
        if (! is_string($value) && ! is_int($value)) {
            return null;
        }
        $value = strtr(trim((string) $value), array_combine(
            preg_split('//u', '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫−', -1, PREG_SPLIT_NO_EMPTY),
            str_split('01234567890123456789.-'),
        ));

        return preg_match('/\A-?[0-9]{1,12}(?:\.[0-9]{1,6})?\z/', $value) ? self::format($value) : null;
    }

    public static function format(string|float|int $value): string
    {
        $value = is_float($value) ? sprintf('%.6F', $value) : (string) $value;
        [$whole, $fraction] = array_pad(explode('.', $value, 2), 2, '');
        $negative = str_starts_with($whole, '-');
        $whole = ltrim($whole, '-0') ?: '0';
        $fraction = rtrim($fraction, '0');
        $sign = $negative && ($whole !== '0' || $fraction !== '') ? '-' : '';

        return $sign.$whole.($fraction === '' ? '' : '.'.$fraction);
    }

    public static function millionths(string $value): int
    {
        [$whole, $fraction] = array_pad(explode('.', $value, 2), 2, '');
        $magnitude = (int) (ltrim($whole, '-').str_pad($fraction, 6, '0'));

        return str_starts_with($whole, '-') ? -$magnitude : $magnitude;
    }
}
