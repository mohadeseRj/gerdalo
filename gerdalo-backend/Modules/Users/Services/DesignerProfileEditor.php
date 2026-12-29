<?php

namespace Modules\Users\Services;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\AdminTranslationService as Translations;
use Modules\Users\Models\User;
use Modules\Users\Policies\DesignerPanelPolicy;

final class DesignerProfileEditor
{
    public function updateOwn(Request $request, array $data): User
    {
        $user = $request->user();
        if (is_string($data['phone'])) {
            $data['phone'] = trim($data['phone']);
        }
        try {
            $saved = Translations::write('designer', $user->id, $data['translations'], function () use ($request, $data, $user) {
                $owner = User::query()->designers()->lockForUpdate()->findOrFail($user->id);
                abort_unless(DesignerPanelPolicy::access($owner), 403);
                abort_unless($owner->designer_profile_version === (int) $data['version'], 409);
                $existing = self::translations($owner);
                $changes = Translations::prepare('designer', $data['translations'], $existing);
                $fa = $changes['fa'] ?? $existing['fa'] ?? [];
                $errors = [];
                if (blank($fa['name'] ?? null)) {
                    $errors['translations.fa.name'] = 'A Persian display name is required.';
                }
                if (! self::hasBiography($fa['description'] ?? null)) {
                    $errors['translations.fa.description'] = 'A Persian biography is required.';
                }
                if ($errors) {
                    throw ValidationException::withMessages($errors);
                }
                foreach ($changes as $code => &$row) {
                    $before = $existing[$code] ?? [];
                    if (blank($row['slug'] ?? null) && filled($row['name'] ?? null)) {
                        $slug = Translations::normalizeSlug($row['name']);
                        $row['slug'] = ($slug === '' ? 'designer' : mb_substr($slug, 0, 180)).'-'.$owner->id;
                    }
                    if (($row['name'] ?? null) !== ($before['name'] ?? null)
                        || ($row['description'] ?? null) !== ($before['description'] ?? null)) {
                        $row['status'] = 'draft';
                        $row['published_at'] = null;
                    }
                }
                unset($row);
                Translations::save($request, $owner, 'designer', $changes, $existing);
                $owner->phone = $data['phone'];
                $owner->designer_profile_version++;
                $owner->save();

                return $owner;
            });
        } catch (UniqueConstraintViolationException $exception) {
            if ($data['phone'] === null || ! DB::table('users')->where('phone', $data['phone'])->where('id', '!=', $user->id)->exists()) {
                throw $exception;
            }
            throw ValidationException::withMessages(['phone' => __('validation.unique', ['attribute' => 'phone'])]);
        }

        return $saved;
    }

    public function updateByAdmin(Request $request, array $data, string $id): User
    {
        $owner = Translations::write('designer', (int) $id, $data['translations'], function () use ($request, $id, $data) {
            $owner = User::query()->designers()->lockForUpdate()->findOrFail($id);
            abort_unless($owner->designer_profile_version === (int) $data['version'], 409);
            $existing = self::translations($owner);
            $changes = Translations::prepare('designer', $data['translations'], $existing);
            foreach ($changes as $code => &$row) {
                if ($row['status'] === 'published') {
                    $row['slug'] = DesignerSlugs::next($owner->id, $existing[$code]['slug'] ?? null, $row['slug'] ?? null, $row['name'] ?? null);
                }
                if ($row['status'] === 'published' && ! self::hasBiography($row['description'] ?? null)) {
                    throw ValidationException::withMessages(["translations.$code.description" => 'A biography is required to publish this language.']);
                }
            }
            unset($row);
            Translations::save($request, $owner, 'designer', $changes, $existing);
            foreach ($changes as $code => $row) {
                DesignerSlugs::remember($owner->id, $code, $existing[$code]['slug'] ?? null, $row['slug'] ?? null);
            }
            $owner->designer_profile_version++;
            $owner->save();

            return $owner;
        });

        return $owner;
    }

    private static function translations(User $owner): array
    {
        return Translations::map('designer', [$owner->id])[$owner->id] ?? [];
    }

    private static function hasBiography(?string $html): bool
    {
        return preg_match('/[^\s\p{Z}]/u', html_entity_decode(strip_tags($html ?? ''), ENT_QUOTES, 'UTF-8')) === 1;
    }
}
