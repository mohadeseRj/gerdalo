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
                $original = $proposal = self::proposal($owner);
                $previous = array_replace($existing, $proposal['translations'] ?? []);
                $changes = Translations::prepare('designer', $data['translations'], $previous);
                $fa = $changes['fa'] ?? $previous['fa'] ?? [];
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
                    $before = $previous[$code] ?? [];
                    if (blank($row['slug'] ?? null) && filled($row['name'] ?? null)) {
                        $slug = Translations::normalizeSlug($row['name']);
                        $row['slug'] = ($slug === '' ? 'designer' : mb_substr($slug, 0, 180)).'-'.$owner->id;
                    }
                    if (($row['name'] ?? null) !== ($before['name'] ?? null)
                        || ($row['description'] ?? null) !== ($before['description'] ?? null)) {
                        if (filled($row['name'] ?? null)) {
                            SellerRequests::checkName($owner, $row['name']);
                        }
                        if (mb_strlen(strip_tags($row['description'] ?? '')) > 300) {
                            throw ValidationException::withMessages(["translations.$code.description" => 'max:300']);
                        }
                        $row['status'] = 'draft';
                        $row['published_at'] = null;
                        $proposal['translations'][$code] = $row;
                    }
                }
                unset($row);
                if (isset($data['links']) && $data['links'] !== ($proposal['links'] ?? $owner->artist_links ?? [])) {
                    $proposal['links'] = $data['links'];
                }
                if ($proposal !== $original) {
                    self::submit($owner, $proposal);
                }
                $owner->guide_consent = $data['guide_consent'] ?? $owner->guide_consent ?? false;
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

    public static function proposal(User $owner): array
    {
        $json = DB::table('designer_profile_reviews')->where('id', $owner->id)->value('proposal');

        return json_decode($json ?? '[]', true);
    }

    public static function submitAvatar(User $owner, ?int $avatar): void
    {
        $proposal = self::proposal($owner);
        $proposal['avatar_id'] = $avatar;
        self::submit($owner, $proposal);
        $owner->designer_profile_version++;
        $owner->save();
    }

    public static function submit(User $owner, array $proposal): void
    {
        DB::table('designer_profile_reviews')->updateOrInsert(['id' => $owner->id], [
            'proposal' => json_encode($proposal, JSON_THROW_ON_ERROR),
            'status' => 'pending', 'submitted_at' => now(),
            'reviewer_id' => null, 'opened_at' => null, 'reason' => null,
        ]);
    }

    public function decide(Request $request, int $id, array $data): void
    {
        DB::transaction(function () use ($request, $id, $data) {
            $owner = User::query()->designers()->lockForUpdate()->findOrFail($id);
            $queue = DB::table('designer_profile_reviews')->where('id', $id);
            $review = $queue->first();
            abort_unless($review?->status === 'pending' && $owner->designer_profile_version === (int) $data['version'], 409);
            $approved = $data['action'] === 'approve';
            if ($approved) {
                $proposal = self::proposal($owner);
                $existing = self::translations($owner);
                $changes = Translations::prepare('designer', $proposal['translations'] ?? [], $existing);
                foreach ($changes as $code => &$row) {
                    SellerRequests::checkName($owner, $row['name']);
                    $old = $existing[$code]['slug'] ?? null;
                    $row['slug'] = DesignerSlugs::next($id, $old, $row['slug'], $row['name']);
                    $row['status'] = 'published';
                    $row['published_at'] = null;
                    DesignerSlugs::remember($id, $code, $old, $row['slug']);
                }
                unset($row);
                Translations::save($request, $owner, 'designer', $changes, $existing);
                if (isset($changes['fa'])) {
                    $owner->artist_key = SellerRequests::nameKey($changes['fa']['name']);
                }
                if (isset($proposal['links'])) {
                    $owner->artist_links = $proposal['links'];
                }
                if (array_key_exists('avatar_id', $proposal)) {
                    $owner->avatar_id = $proposal['avatar_id'];
                }
                $queue->delete();
            } else {
                $queue->update(['status' => 'changes', 'reason' => trim($data['reason'])]);
            }
            $owner->designer_profile_version++;
            $owner->save();
            \Modules\Users\Notifications\NoticePublisher::publish($owner, 'profile_review', ['status' => $approved
                ? ['fa' => 'تأیید شد', 'en' => 'approved'] : ['fa' => 'نیاز به اصلاح', 'en' => 'changes needed']]);
        });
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
