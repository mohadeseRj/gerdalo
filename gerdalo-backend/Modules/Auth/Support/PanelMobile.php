<?php

namespace Modules\Auth\Support;

use App\Support\InputText;
use Modules\Users\Models\User;

final class PanelMobile
{
    public const LOCAL = '09000000000';
    public const LOCAL_EMAIL = 'panel-demo@gerdalo.test';

    public static function normalize(mixed $value): ?string
    {
        if (!is_string($value)) {
            return null;
        }
        $value = str_replace(['(', ')', '-'], '', InputText::number($value));

        return preg_match('/\A(?:\+98|0098|98|0)?9[0-9]{9}\z/', $value) ? '0'.substr($value, -10) : null;
    }

    public static function localEnabled(): bool
    {
        return app()->environment('local') && is_string(config('services.local_panel_password'))
            && strlen(config('services.local_panel_password')) >= 12;
    }

    public static function allowed(User $user): bool
    {
        $phone = self::normalize($user->phone);
        if ($phone === self::LOCAL || $user->email === self::LOCAL_EMAIL) {
            return self::localEnabled() && $phone === self::LOCAL && $user->email === self::LOCAL_EMAIL;
        }

        return $phone !== null;
    }

    public static function matches(string $phone)
    {
        $number = substr($phone, 1);
        return User::withTrashed()->whereIn('phone', [$phone, $number, "+98$number", "0098$number", "98$number"]);
    }
}
