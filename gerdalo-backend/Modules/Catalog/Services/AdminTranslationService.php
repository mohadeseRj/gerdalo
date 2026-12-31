<?php

namespace Modules\Catalog\Services;

use App\Models\ContentTranslation;
use App\Models\Language;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\Product;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;

class AdminTranslationService
{
    public static function languages()
    {
        return DB::table('languages')->crossJoin('language_settings')->where('languages.is_active', true)
            ->select('languages.*')->selectRaw('languages.code = language_settings.default_code AS is_default')
            ->orderBy('position')->orderBy('code')->get()->map(function ($language) {
                $language->is_active = (bool) $language->is_active;
                $language->is_default = (bool) $language->is_default;
                return $language;
            });
    }

    public static function normalizeSlug(string $slug): string
    {
        $slug = mb_strtolower(\App\Support\InputText::normalize($slug));
        $slug = preg_replace('/[\s_]+/u', '-', $slug) ?? '';
        $slug = preg_replace('/[^\pL\pN-]+/u', '', $slug) ?? '';

        return trim(preg_replace('/-+/u', '-', $slug) ?? '', '-');
    }

    public static function rules(string $type, array $codes): array
    {
        $fields = match ($type) {
            'product' => ['name', 'title', 'slug', 'description'],
            'designer', 'collection' => ['name', 'slug', 'description'],
            'tag' => ['name', 'slug'],
            default => ['name', 'slug', 'description', 'print_description'],
        };
        $rules = ['translations' => ['present', 'array:'.implode(',', $codes)]];
        foreach ($codes as $code) {
            $prefix = "translations.$code";
            $rules[$prefix] = ['sometimes', 'array:'.implode(',', [...$fields, 'status', 'published_at'])];
            $rules["$prefix.status"] = ['sometimes', Rule::in(['draft', 'published'])];
            $rules["$prefix.published_at"] = ['nullable', 'date'];
            foreach ($fields as $field) {
                $max = in_array($field, ['description', 'print_description'], true) ? 20000 : 255;
                if ($type === 'product' && $field === 'description') {
                    $max = config('catalog.products.description_max_chars');
                }
                $rules["$prefix.$field"] = ['nullable', 'string', "max:$max"];
                if ($type === 'category') {
                    $rules["$prefix.$field"][] = function ($attribute, $value, $fail): void {
                        if (is_string($value) && preg_match('/<\s*script\b|javascript\s*:|on\w+\s*=/iu', $value)) {
                            $fail("The $attribute field contains unsafe content.");
                        }
                    };
                }
            }
        }

        return $rules;
    }

    public static function prepare(string $type, array $input, array $existing): array
    {
        $changes = [];
        foreach ($input as $code => $values) {
            if ($type === 'product' && !array_key_exists('name', $values) && array_key_exists('title', $values)) {
                $values['name'] = $values['title'];
            }
            foreach (['name', 'title'] as $field) {
                if (is_string($values[$field] ?? null)) {
                    $values[$field] = \App\Support\InputText::normalize($values[$field]);
                }
            }
            if (array_key_exists('description', $values) && in_array($type, ['product', 'designer', 'collection'], true)) {
                $values['description'] = CatalogHtmlSanitizer::clean($values['description'], "translations.$code.description", allowLinks: $type !== 'designer');
                if (strlen($values['description'] ?? '') > 65535) {
                    throw ValidationException::withMessages(["translations.$code.description" => 'The formatted description exceeds the storage limit.']);
                }
            }
            if (array_key_exists('slug', $values)) {
                $raw = $values['slug'];
                $normalized = self::normalizeSlug($raw ?? '');
                $values['slug'] = $normalized === '' ? null : $normalized;
                if (filled($raw) && $values['slug'] === null) {
                    throw ValidationException::withMessages(["translations.$code.slug" => 'The slug format is invalid.']);
                }
            }
            if (isset($values['published_at'])) {
                $values['published_at'] = \Illuminate\Support\Carbon::parse($values['published_at'])->utc()->toDateTimeString();
            }
            $changes[$code] = $values + ($existing[$code] ?? []) + ['status' => 'draft', 'published_at' => null];
        }

        return $changes;
    }

    public static function legacyValues(array $translations, array $codes): array
    {
        $localeOrder = array_unique(['fa', Language::defaultCode(), ...$codes]);
        foreach ($localeOrder as $code) {
            if (filled($translations[$code]['name'] ?? null)) {
                return $translations[$code];
            }
        }

        return ['name' => '', 'slug' => null];
    }

    public static function legacySlug(string $table, ?string $preferred, ?int $id = null): string
    {
        if ($preferred !== null && !DB::table($table)->where('slug', $preferred)
            ->when($id, fn ($query) => $query->where('id', '!=', $id))->exists()) {
            return $preferred;
        }

        return 'catalog-'.strtolower((string) Str::ulid());
    }

    public static function write(string $type, ?int $id, array $translations, Closure $operation): mixed
    {
        try {
            return DB::transaction($operation, 3);
        } catch (UniqueConstraintViolationException $exception) {
            $errors = [];
            foreach ($translations as $code => $translation) {
                $slug = self::normalizeSlug($translation['slug'] ?? '');
                if ($slug !== '' && self::slugOwner($type, $code, $slug, $id)) {
                    $errors["translations.$code.slug"] = 'The slug has already been taken for this language.';
                }
            }
            if ($errors) throw ValidationException::withMessages($errors);

            // Legacy slug columns are still globally unique. Re-read them after a concurrent insert.
            if (preg_match('/(?:products|product_models|catalog_categories)[._]slug/', $exception->getMessage())) {
                return DB::transaction($operation, 3);
            }

            throw $exception;
        }
    }

    public static function permission(string $type): string
    {
        return match ($type) {
            'category' => 'catalog.categories.publish',
            'designer' => 'designers.profile.publish',
            default => 'catalog.products.publish',
        };
    }

    public static function missing(array $translation, array $variants, string $locale): array
    {
        $missing = [];
        foreach (['name', 'slug'] as $field) {
            if (blank($translation[$field] ?? null)) $missing[] = $field;
        }
        foreach ($variants as $variant) {
            $localized = $variant['translations'][$locale] ?? [];
            foreach ($variant['fields'] as $field) {
                if (($localized['status'] ?? null) !== 'published' || blank($localized[$field] ?? null)) {
                    $missing[] = 'variants.'.$variant['id'].'.'.$field;
                }
            }
        }

        return $missing;
    }

    public static function variantsByModel(array $modelIds): array
    {
        if (!$modelIds) return [];

        $variants = DB::table('catalog_variants')->whereIn('product_model_id', $modelIds)
            ->where('is_active', true)->where('selection_enabled', true)->orderBy('id')->get();
        $translations = self::map('variant', $variants->pluck('id')->all());

        return $variants->groupBy('product_model_id')->map(fn ($items) => $items->map(function ($variant) use ($translations) {
            $localized = $translations[$variant->id] ?? [];
            $fields = array_values(array_filter(['color', 'size', 'model'], fn ($field) =>
                filled($variant->$field) || collect($localized)->contains(fn ($row) => filled($row[$field] ?? null))));

            return ['id' => $variant->id, 'fields' => $fields, 'translations' => $localized];
        })->all())->all();
    }

    public static function completeness(array $translations, array $variants, array $codes): array
    {
        $report = [];
        foreach ($codes as $code) {
            $report[$code] = self::missing($translations[$code] ?? [], $variants, $code);
        }

        return $report;
    }

    public static function filter(Builder $query, Request $request, string $type): void
    {
        $filter = $request->validate([
            'translation_locale' => ['required_with:translation_status', Rule::exists('languages', 'code')->where('is_active', true)],
            'translation_status' => ['required_with:translation_locale', Rule::in(['draft', 'published', 'incomplete'])],
        ]);
        if (!$filter) return;

        $code = $filter['translation_locale'];
        $status = $filter['translation_status'];
        $translated = fn (Builder $related) => $related->where('locale', $code);
        if ($status === 'published') {
            $query->whereHas('translations', fn (Builder $related) => $translated($related)->where('status', 'published'));
        } elseif ($status === 'draft') {
            $query->whereDoesntHave('translations', fn (Builder $related) => $translated($related)->where('status', 'published'));
        } else {
            // Compute completeness before pagination, including variant labels shared by the product model.
            $ids = (clone $query)->get();
            $translations = self::map($type, $ids->pluck('id')->all());
            $variants = $type === 'product' ? self::variantsByModel($ids->pluck('product_model_id')->filter()->unique()->values()->all()) : [];
            $missing = $ids->filter(fn ($row) => self::missing($translations[$row->id][$code] ?? [], $variants[$row->product_model_id ?? 0] ?? [], $code));
            $query->whereIntegerInRaw($query->getModel()->qualifyColumn('id'), $missing->pluck('id')->all());
        }
    }

    public static function save(Request $request, Product|Category|User $owner, string $type, array $changes, array $existing, array $variants = []): void
    {
        $errors = [];
        foreach ($changes as $code => $values) {
            $before = $existing[$code] ?? [];
            $statusChanged = ($before['status'] ?? 'draft') !== $values['status'];
            $dateChanged = ($before['published_at'] ?? null) !== $values['published_at'];
            if ($statusChanged || ($dateChanged && $values['status'] === 'published')) {
                $withdrawOwnProfile = $type === 'designer' && $values['status'] === 'draft'
                    && $request->user()->isDesigner() && $request->user()->id === $owner->id;
                abort_unless($withdrawOwnProfile || $request->user()->can(self::permission($type)), 403);
                abort_if($type === 'product' && $values['status'] === 'published' && $owner->review_status !== null
                    && $owner->review_status !== ProductReview::APPROVED, 409, 'Review approval is required before publication.');
            }
            if ($values['status'] === 'published') {
                $missing = self::missing($values, $variants, $code);
                if ($type === 'designer' && blank(trim(strip_tags($values['description'] ?? '')))) {
                    $missing[] = 'description';
                }
                foreach ($missing as $field) {
                    $errors["translations.$code.$field"] = "The $field field is required to publish $code.";
                }
            }
            if (isset($values['slug']) && $values['slug'] !== ($before['slug'] ?? null)
                && self::slugOwner($type, $code, $values['slug'], $owner->id)) {
                $errors["translations.$code.slug"] = 'The slug has already been taken for this language.';
            }
        }
        if ($errors) throw ValidationException::withMessages($errors);

        foreach ($changes as $code => $values) {
            $before = $existing[$code] ?? [];
            $attributes = array_intersect_key($values, array_flip(['name', 'title', 'slug', 'description', 'print_description', 'status', 'published_at']));
            $owner->translations()->updateOrCreate(['locale' => $code], ['entity_type' => $type] + $attributes);
            if (($before['status'] ?? 'draft') !== $values['status']
                || ($values['status'] === 'published' && ($before['published_at'] ?? null) !== $values['published_at'])) {
                self::audit($request, $owner->id, $type, $code, $before, $values);
            }
        }
    }

    public static function slugOwner(string $type, string $code, string $slug, ?int $except): bool
    {
        // Ready products and raw models share the /products/{slug} address.
        if ($type === 'product' && DB::table('product_models')->whereNotNull('raw_status')->where('slug', $slug)->exists()) {
            return true;
        }

        return DB::table('content_translations')->where('entity_type', $type)->where('locale', $code)->where('slug', $slug)
            ->when($except, fn ($query) => $query->where($type.'_id', '!=', $except))->exists();
    }

    private static function audit(Request $request, int $id, string $type, string $code, array $before, array $after): void
    {
        $snapshot = fn (array $translation) => [
            'status' => $translation['status'] ?? 'draft',
            'published_at' => $translation['published_at'] ?? null,
        ];
        $action = match (true) {
            $snapshot($before)['status'] === $after['status'] => 'rescheduled',
            $after['status'] === 'published' => 'published',
            default => 'unpublished',
        };
        $logs = app(LogService::class);
        $entry = $logs->log([
            'type' => 'audit', 'category' => $type === 'designer' ? 'user' : 'catalog', 'action' => 'translation.'.$action,
            'description' => 'Translation publication changed',
            'actor_id' => $request->user()->id, 'subject_type' => $type === 'designer' ? 'user' : $type, 'subject_id' => $id,
            'meta' => ['locale' => $code, 'before' => $snapshot($before), 'after' => $snapshot($after)],
        ]);
        abort_unless($entry, 500, 'The publication change could not be audited.');
    }

    public static function map(string $entityType, array $ownerIds): array
    {
        if (!$ownerIds) return [];

        return ContentTranslation::query()->where('entity_type', $entityType)->whereIntegerInRaw($entityType.'_id', $ownerIds)
            ->get()->groupBy($entityType.'_id')->map(fn ($rows) => $rows->keyBy('locale')->map(function (ContentTranslation $row) {
                return array_replace($row->toArray(), ['published_at' => $row->getRawOriginal('published_at')]);
            })->all())->all();
    }
}
