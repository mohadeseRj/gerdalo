<?php

namespace App\Support;

final class InputText
{
    public static function normalize(string $value): string
    {
        $value = strtr(self::normalizeDigits($value), ['ي' => 'ی', 'ك' => 'ک']);

        return trim(preg_replace('/\s+/u', ' ', $value));
    }

    public static function number(string $value): string
    {
        return str_replace([' ', '٫'], ['', '.'], self::normalize($value));
    }

    public static function normalizeNumbers(\Illuminate\Http\Request $request, string ...$fields): void
    {
        foreach ($fields as $field) {
            $value = $request->input($field);
            if (is_string($value)) {
                $request->merge([$field => self::number($value)]);
            }
        }
    }

    public static function normalizeDigits(mixed $value): mixed
    {
        return is_string($value) ? strtr($value, self::DIGITS) : $value;
    }

    public const DIGITS = [
        '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
        '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
        '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4',
        '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
    ];
}
