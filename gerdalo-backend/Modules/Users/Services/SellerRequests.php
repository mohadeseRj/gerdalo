<?php

namespace Modules\Users\Services;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\DesignerTerms;
use Modules\Users\Support\IranAddressLocations;
use Modules\Users\Support\MarketplaceIdentity;

final class SellerRequests
{
    public const FIELDS = [
        1 => ['first_name', 'last_name', 'national_id', 'birth_date', 'document', 'identity_file'],
        2 => ['iban', 'card', 'holder'],
        3 => ['province_id', 'city_id', 'address_line', 'postal_code', 'contact_email'],
        4 => ['artist', 'bio', 'avatar', 'consent'],
        5 => ['experience', 'duration', 'specialties', 'other', 'tools', 'sample_files'],
        6 => ['terms_version', 'accept_terms', 'accept_rights', 'accept_accuracy'],
    ];

    public static function disk()
    {
        return Storage::disk('designer_files');
    }

    public static function path(int $user, string $file): string
    {
        return "seller-requests/$user/$file";
    }

    private const LEGACY_LINKS = ['links', 'shop', 'samples', 'portfolio'];

    public static function data(?object $row): array
    {
        return array_diff_key(self::storedData($row), array_flip(self::LEGACY_LINKS));
    }

    public static function preserveLegacyLinks(?object $row, array $fields): array
    {
        return $fields + array_intersect_key(self::storedData($row), array_flip(self::LEGACY_LINKS));
    }

    private static function storedData(?object $row): array
    {
        return $row ? json_decode(Crypt::decryptString($row->payload), true, flags: JSON_THROW_ON_ERROR) : [];
    }

    public static function expire(): void
    {
        $ids = DB::table('seller_requests')->where('expires_at', '<=', now())->pluck('user_id');
        foreach ($ids as $id) {
            DB::transaction(function () use ($id) {
                User::lockForUpdate()->find($id);
                $row = DB::table('seller_requests')->lockForUpdate()->where('user_id', $id)->where('expires_at', '<=', now())->first();
                if (!$row) return;
                DB::table('seller_requests')->where('user_id', $id)->delete();
                DB::table('seller_request_files')->where('user_id', $id)->delete();
                DB::afterCommit(fn () => self::disk()->deleteDirectory("seller-requests/$id"));
            });
        }
    }

    public static function assertWritable(User $user): void
    {
        abort_unless(in_array($user->designer_status, [null, DesignerAccess::REJECTED, DesignerAccess::REPAIR], true), 409, 'already_submitted');
    }

    public static function nameKey(string $name): string
    {
        $key = mb_strtolower(\App\Support\InputText::normalize($name));
        return hash('sha256', preg_replace('/[\s_\x{200c}.-]+/u', '', $key));
    }

    public static function checkName(User $user, string $name): void
    {
        if (mb_strlen($name) < 2 || mb_strlen($name) > 30
            || !preg_match('/^[\pL\pN _.\x{200c}-]+$/u', $name)
            || preg_match('/gerdalo|گردالو|admin|ادمین|پشتیبانی/iu', $name)) {
            throw ValidationException::withMessages(['artist' => 'artist_invalid']);
        }
        $key = self::nameKey($name);
        if (User::where('id', '!=', $user->id)->where('artist_key', $key)->exists()
            || DB::table('content_translations')->whereNotNull('designer_id')->where('designer_id', '!=', $user->id)
                ->pluck('name')->contains(fn ($value) => self::nameKey($value ?? '') === $key)) {
            throw ValidationException::withMessages(['artist' => 'artist_duplicate']);
        }
    }

    public static function validIban(string $iban): bool
    {
        if (!preg_match('/^IR[0-9]{24}$/D', $iban)) return false;
        $sequence = substr($iban, 4).'1827'.substr($iban, 2, 2);
        $remainder = 0;
        foreach (str_split($sequence) as $digit) $remainder = ($remainder * 10 + (int) $digit) % 97;
        return $remainder === 1;
    }

    public static function clean(User $user, array $input): array
    {
        Validator::make($input, array_fill_keys(self::LEGACY_LINKS, 'missing'))->validate();
        $data = array_intersect_key($input, array_flip(array_merge(...array_values(self::FIELDS))));
        foreach ($data as $field => $value) {
            if (is_string($value)) $data[$field] = in_array($field, ['national_id', 'iban', 'card', 'postal_code'], true)
                ? \App\Support\InputText::number($value) : trim($value);
        }
        foreach (['first_name', 'last_name', 'national_id'] as $name) {
            if (filled($user->$name)) $data[$name] = $user->$name;
        }
        if (isset($data['iban']) && is_string($data['iban'])) $data['iban'] = strtoupper(str_replace(' ', '', $data['iban']));
        $rules = [
            'province_id' => 'nullable|integer', 'city_id' => 'nullable|integer',
            'sample_files' => 'nullable|array|list|max:5', 'specialties' => 'nullable|array|list|max:7',
            'tools' => 'nullable|array|list|max:5', 'terms_version' => 'nullable|integer',
        ];
        foreach (['sample_files', 'specialties', 'tools'] as $field) $rules[$field.'.*'] = 'string|max:500';
        foreach (['accept_terms', 'accept_rights', 'accept_accuracy', 'consent'] as $field) $rules[$field] = 'nullable|boolean';
        foreach ($data as $key => $value) $rules[$key] ??= 'nullable|string|max:500';
        $data = Validator::make($data, $rules)->validate();
        $files = DB::table('seller_request_files')->where('user_id', $user->id)->pluck('kind', 'id');
        foreach (['identity_file' => 'identity', 'avatar' => 'avatar'] as $field => $type) {
            if (filled($data[$field] ?? null) && $files->get($data[$field]) !== $type) {
                throw ValidationException::withMessages([$field => 'file_invalid']);
            }
        }
        foreach ($data['sample_files'] ?? [] as $id) {
            if ($files->get($id) !== 'sample') throw ValidationException::withMessages(['sample_files' => 'file_invalid']);
        }
        return $data;
    }

    public static function check(User $user, array $data, int $step): void
    {
        $rules = match ($step) {
            1 => MarketplaceIdentity::RULES + [
                'birth_date' => 'required|date_format:Y-m-d|before_or_equal:today',
                'document' => 'required|in:card,birth', 'identity_file' => 'required|uuid',
            ],
            2 => ['iban' => 'required|string', 'card' => 'required|digits:16', 'holder' => 'required|string|max:200'],
            3 => ['province_id' => 'required|integer', 'city_id' => 'required|integer',
                'address_line' => 'required|string|min:10|max:500', 'postal_code' => 'required|digits:10',
                'contact_email' => 'nullable|email|max:190'],
            4 => ['artist' => 'required|string|min:2|max:30', 'bio' => 'nullable|string|max:300'],
            5 => ['experience' => 'required|in:beginner,experienced', 'duration' => 'required_if:experience,experienced|nullable|in:lt1,one3,three5,gt5',
                'specialties' => 'required|array|min:1', 'specialties.*' => 'distinct|in:typography,illustration,logo,character,pattern,calligraphy,other',
                'tools.*' => 'distinct|in:illustrator,photoshop,procreate,corel,other'],
            6 => ['terms_version' => 'required|integer', 'accept_terms' => 'accepted', 'accept_rights' => 'accepted', 'accept_accuracy' => 'accepted'],
        };
        Validator::make($data, $rules)->validate();
        $errors = [];
        if ($step === 1) {
            if (!$user->phone) $errors['phone'] = 'phone_required';
            if ($data['document'] === 'birth' && \Illuminate\Support\Carbon::parse($data['birth_date'])->age >= 18) $errors['document'] = 'adult';
            if (!MarketplaceIdentity::valid($data['national_id'])) $errors['national_id'] = 'national_invalid';
            elseif (MarketplaceIdentity::duplicate($user, $data['national_id'])) $errors['national_id'] = 'national_duplicate';
        } elseif ($step === 2) {
            if (!self::validIban($data['iban'])) $errors['iban'] = 'iban_invalid';
            elseif (DB::table('seller_requests')->where('user_id', '!=', $user->id)->where('iban_key', MarketplaceIdentity::fingerprint($data['iban']))->exists()) {
                $errors['iban'] = 'iban_duplicate';
            }
            $normalize = fn ($name) => preg_replace('/[\s\x{200c}]+/u', '', \App\Support\InputText::normalize($name));
            if ($normalize($data['holder']) !== $normalize($data['first_name'].' '.$data['last_name'])) $errors['holder'] = 'holder_invalid';
        } elseif ($step === 3) {
            $province = collect((new IranAddressLocations())->all())->firstWhere('id', $data['province_id']);
            if (!$province) $errors['province_id'] = 'invalid';
            elseif (!collect($province['cities'])->firstWhere('id', $data['city_id'])) $errors['city_id'] = 'invalid';
        } elseif ($step === 4) {
            self::checkName($user, $data['artist']);
        } elseif ($step === 5 && in_array('other', $data['specialties']) && blank($data['other'] ?? null)) {
            $errors['other'] = 'required';
        } elseif ($step === 6 && (int) $data['terms_version'] !== (int) (new DesignerTerms())->current()?->version) {
            $errors['terms_version'] = 'terms_changed';
        }
        if ($errors) throw ValidationException::withMessages($errors);
    }
}
