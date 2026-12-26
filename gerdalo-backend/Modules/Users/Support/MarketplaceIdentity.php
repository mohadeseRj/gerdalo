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
        return \App\Support\InputText::normalizeDigits($value);
    }
}
