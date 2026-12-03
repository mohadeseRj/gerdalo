<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ContentLocale;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\AdminTranslationService as Translations;
use Modules\Catalog\Services\CatalogHtmlSanitizer;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\PublicTaxonomy;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

final class DesignerProfileController extends Controller
{
    public function own(Request $request): JsonResponse
    {
        return response()->json(['data' => self::profile($request->user())]);
    }

    public function updateOwn(Request $request): JsonResponse
    {
        $user = $request->user();
        $codes = ['fa', 'en'];
        $rules = Translations::rules('designer', $codes);
        foreach ($codes as $code) {
            $rules["translations.$code"] = ['sometimes', 'array:name,description'];
        }
        $data = $request->validate($rules + [
            'version' => ['required', 'integer', 'min:1'],
            'phone' => ['present', 'nullable', 'string', 'regex:/^\+?[0-9]{8,15}$/', Rule::unique('users')->ignore($user)],
        ]);
        if (is_string($data['phone'])) {
            $data['phone'] = trim($data['phone']);
        }
        try {
            $saved = Translations::write('designer', $user->id, $data['translations'], function () use ($request, $data, $user) {
                $owner = User::query()->designers()->lockForUpdate()->findOrFail($user->id);
                abort_unless(DesignerAccess::allowsPanel($owner), 403);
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

        return response()->json(['data' => self::profile($saved)]);
    }

    public function updateByAdmin(Request $request, string $id): JsonResponse
    {
        $codes = Translations::languages()->pluck('code')->all();
        $data = $request->validate(Translations::rules('designer', $codes) + [
            'version' => ['required', 'integer', 'min:1'],
        ]);
        $owner = Translations::write('designer', (int) $id, $data['translations'], function () use ($request, $id, $data) {
            $owner = User::query()->designers()->lockForUpdate()->findOrFail($id);
            abort_unless($owner->designer_profile_version === (int) $data['version'], 409);
            $existing = self::translations($owner);
            $changes = Translations::prepare('designer', $data['translations'], $existing);
            foreach ($changes as $code => $row) {
                if ($row['status'] === 'published' && ! self::hasBiography($row['description'] ?? null)) {
                    throw ValidationException::withMessages(["translations.$code.description" => 'A biography is required to publish this language.']);
                }
            }
            Translations::save($request, $owner, 'designer', $changes, $existing);
            $owner->designer_profile_version++;
            $owner->save();

            return $owner;
        });

        return response()->json(['data' => self::profile($owner)]);
    }

    public function dashboard(Request $request): JsonResponse
    {
        $id = $request->user()->id;
        $counts = DB::table('products')->where('designer_id', $id)->whereNull('deleted_at')
            ->selectRaw('review_status, COUNT(*) AS quantity')->groupBy('review_status')->pluck('quantity', 'review_status');
        $published = ProductOffer::visibleProducts()->where('products.designer_id', $id)
            ->whereExists(function ($query) {
                $query->from('content_translations as translation')
                    ->join('languages', 'languages.code', '=', 'translation.locale')
                    ->whereColumn('translation.product_id', 'products.id')->where('languages.is_active', true);
                ContentLocale::constrainPublished($query, 'translation');
            })->count();

        return response()->json(['data' => [
            'total' => (int) $counts->sum(), 'published' => $published,
            'draft' => (int) $counts->get('draft', 0), 'pending_review' => (int) $counts->get('pending_review', 0),
            'approved' => (int) $counts->get('approved', 0), 'rejected' => (int) $counts->get('rejected', 0),
        ]]);
    }

    public function publicProfile(Request $request, string $slug): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $data = $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:10000']]);
        $query = DB::table('users')->where('users.type', User::TYPE_DESIGNER)->whereNull('users.deleted_at')
            ->whereIn('users.designer_status', [DesignerAccess::APPROVED, DesignerAccess::DISABLED]);
        $locale->join($query, 'designer', 'users.id', 'dt');
        $profile = $query->where('dt.slug', $slug)->first(['users.id', 'users.avatar_id', 'dt.name', 'dt.slug', 'dt.description']);
        abort_unless($profile, 404);
        $avatar = (new User(['avatar_id' => $profile->avatar_id]))->getAvatarForApi();
        $profile->avatar = $avatar ? ['url' => $avatar['url']] : null;
        unset($profile->avatar_id);
        $profile->description = CatalogHtmlSanitizer::forDisplay($profile->description);

        $alternates = DB::table('content_translations as dt')->join('languages', 'languages.code', '=', 'dt.locale')
            ->where('dt.designer_id', $profile->id)->where('languages.is_active', true)->whereNotNull('dt.slug');
        ContentLocale::constrainPublished($alternates, 'dt');

        $products = ProductOffer::query($locale)->where('products.designer_id', $profile->id)
            ->orderByDesc('products.published_at')->orderByDesc('products.id')->paginate(20, page: $data['page'] ?? 1);
        $products->through(fn ($row) => $locale->present(ProductOffer::present($row)));

        return response()->json(['data' => [
            'profile' => $profile, 'locales' => $alternates->pluck('dt.slug', 'dt.locale'), 'products' => $products,
            'collections' => PublicTaxonomy::links('collection', $locale, designerId: $profile->id),
        ]])->header('Cache-Control', 'no-store');
    }

    public static function profile(User $owner): array
    {
        $translations = self::translations($owner);
        $translations['fa'] ??= ['name' => trim($owner->first_name.' '.$owner->last_name), 'status' => 'draft'];
        $fields = array_flip(['name', 'slug', 'description', 'status', 'published_at']);

        return [
            'version' => $owner->designer_profile_version,
            'phone' => $owner->phone,
            'avatar' => $owner->getAvatarForApi(),
            'translations' => array_map(function (array $translation) use ($fields) {
                $translation['description'] = CatalogHtmlSanitizer::forDisplay($translation['description'] ?? null);

                return array_intersect_key($translation, $fields);
            }, $translations),
        ];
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
