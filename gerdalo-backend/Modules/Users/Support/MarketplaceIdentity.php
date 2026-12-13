<?php

namespace Modules\Users\Support;

use Modules\Users\Models\User;

final class MarketplaceIdentity
{
    public const RULES = [
        'first_name' => ['required', 'string', 'max:100'],
        'last_name' => ['required', 'string', 'max:100'],
        'national_id' => ['required', 'string', 'regex:/\A[0-9]{10}\z/'],
    ];

    public static function missing(User $user): array
    {
        return array_values(array_filter(array_keys(self::RULES), fn (string $field) => blank($user->$field)));
    }

    public static function normalizeDigits(mixed $value): mixed
    {
        return is_string($value) ? strtr($value, [
            '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
            '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
            '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4',
            '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
        ]) : $value;
    }
}
