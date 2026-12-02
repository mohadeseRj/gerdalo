<?php

namespace Modules\Catalog\Services;

use App\Models\ContentTranslation;
use App\Models\Language;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class AdminTranslationService
{
    public static function languages()
    {
        return DB::table('languages')->crossJoin('language_settings')->where('languages.is_active', true)
            ->select('languages.*')->selectRaw('languages.code = language_settings.default_code AS is_default')
            ->orderBy('position')->orderBy('code')->get()->map(function ($language) {
                $language->is_active=(bool)$language->is_active; $language->is_default=(bool)$language->is_default; return $language;
            });
    }

    public static function normalizeSlug(string $slug): string
    {
        $slug = mb_strtolower(trim($slug));
        $slug = preg_replace('/[\s_]+/u', '-', $slug) ?? '';
        $slug = preg_replace('/[^\pL\pN-]+/u', '', $slug) ?? '';
        return trim(preg_replace('/-+/u', '-', $slug) ?? '', '-');
    }

    public static function validate(Request $request, string $entityType, ?int $ownerId, array $textFields): array
    {
        $languages = self::languages();
        $default = Language::defaultCode();
        $rules = [
            'translations' => ['required', 'array'],
            'is_active' => ['sometimes', 'boolean'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:2147483647'],
        ];
        $plain = function (string $attribute, mixed $value, \Closure $fail): void {
            if ($value !== null && preg_match('/<\s*script\b|javascript\s*:|on\w+\s*=/iu', (string) $value)) {
                $fail("The $attribute field contains unsafe content.");
            }
        };
        foreach ($languages as $language) {
            $code = $language->code;
            $rules["translations.$code"] = ['required', 'array'];
            $rules["translations.$code.name"] = [$code === $default ? 'required' : 'nullable', 'string', 'max:255', $plain];
            $rules["translations.$code.slug"] = [$code === $default ? 'required' : 'nullable', 'string', 'max:255', $plain];
            foreach ($textFields as $field) {
                $rules["translations.$code.$field"] = ['nullable', 'string', 'max:20000', $plain];
            }
        }
        $validator = Validator::make($request->all(), $rules);
        $validator->after(function ($validator) use ($request, $languages, $entityType, $ownerId): void {
            foreach ($languages as $language) {
                $translation = $request->input('translations.'.$language->code, []);
                $name = trim((string) ($translation['name'] ?? ''));
                $slug = self::normalizeSlug((string) ($translation['slug'] ?? ''));
                if (($name === '') !== ($slug === '')) {
                    $validator->errors()->add('translations.'.$language->code.'.slug', 'Name and slug must be provided together.');
                }
                if ($slug !== '' && !preg_match('/^[\pL\pN]+(?:-[\pL\pN]+)*$/u', $slug)) {
                    $validator->errors()->add('translations.'.$language->code.'.slug', 'The slug format is invalid.');
                }
                $duplicate = DB::table('content_translations')->where('entity_type', $entityType)
                    ->where('locale', $language->code)->where('slug', $slug)
                    ->when($ownerId, fn ($query) => $query->where($entityType.'_id', '!=', $ownerId))->exists();
                if ($slug !== '' && $duplicate) {
                    $validator->errors()->add('translations.'.$language->code.'.slug', 'The slug has already been taken for this language.');
                }
            }
        });
        return $validator->validate();
    }

    public static function save(string $entityType, int $ownerId, array $translations, array $fields): void
    {
        foreach (self::languages() as $language) {
            $values = $translations[$language->code] ?? [];
            $name = trim((string) ($values['name'] ?? ''));
            $slug = self::normalizeSlug((string) ($values['slug'] ?? ''));
            if ($name === '' && $slug === '') {
                ContentTranslation::query()->where($entityType.'_id', $ownerId)->where('locale', $language->code)->delete();
                continue;
            }
            $payload = ['entity_type' => $entityType, $entityType.'_id' => $ownerId, 'locale' => $language->code, 'name' => $name, 'slug' => $slug];
            foreach ($fields as $field) $payload[$field] = array_key_exists($field, $values) ? $values[$field] : null;
            ContentTranslation::query()->firstOrNew([$entityType.'_id' => $ownerId, 'locale' => $language->code], ['status' => 'published'])->fill($payload)->save();
        }
    }

    public static function map(string $entityType, array $ownerIds): array
    {
        return ContentTranslation::query()->where('entity_type', $entityType)->whereIn($entityType.'_id', $ownerIds)
            ->get()->groupBy($entityType.'_id')->map(fn ($rows) => $rows->keyBy('locale')->map(fn ($row) => $row->toArray())->all())->all();
    }
}
