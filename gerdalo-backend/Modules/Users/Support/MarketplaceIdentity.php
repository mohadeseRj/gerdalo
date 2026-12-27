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

    public static function fingerprint(string $id): string
    {
        return hash_hmac('sha256', $id, config('app.key'));
    }

    public static function apply(User $user, array $fields): void
    {
        foreach (array_keys(self::RULES) as $field) {
            if ($user->designer_application && array_key_exists($field, $fields) && $fields[$field] !== $user->$field) {
                throw \Illuminate\Validation\ValidationException::withMessages([$field => 'identity_locked']);
            }
        }
        if (array_key_exists('national_id', $fields) && $fields['national_id'] !== $user->national_id) {
            $id = $fields['national_id'];
            $hash = $id ? self::fingerprint($id) : null;
            if ($id) {
                $sum = 0;
                for ($i = 0; $i < 9; $i++) {
                    $sum += (int) $id[$i] * (10 - $i);
                }
                $remainder = $sum % 11;
                if (count(array_unique(str_split($id))) === 1 || (int) $id[9] !== ($remainder < 2 ? $remainder : 11 - $remainder)
                    || User::withTrashed()->where('national_id_key', $hash)->exists()
                    || User::withTrashed()->whereNull('national_id_key')->whereNotNull('national_id')
                        ->cursor()->contains(fn (User $other) => $other->national_id === $id)) {
                    throw \Illuminate\Validation\ValidationException::withMessages(['national_id' => 'invalid_or_duplicate']);
                }
            }
            $fields['national_id_key'] = $hash;
        }
        try {
            $user->forceFill($fields)->save();
        } catch (\Illuminate\Database\UniqueConstraintViolationException $e) {
            if (!isset($fields['national_id_key'])) throw $e;
            throw \Illuminate\Validation\ValidationException::withMessages(['national_id' => 'invalid_or_duplicate']);
        }
    }

    public static function normalizeDigits(mixed $value): mixed
    {
        return \App\Support\InputText::normalizeDigits($value);
    }
}
