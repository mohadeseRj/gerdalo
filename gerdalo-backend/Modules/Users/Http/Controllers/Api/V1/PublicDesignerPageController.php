<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Modules\Catalog\Services\CatalogHtmlSanitizer;
use Modules\Users\Models\User;
use Modules\Users\Services\DesignerDirectory;
use Modules\Users\Services\DesignerSeo;
use Modules\Users\Services\DesignerShowcase;
use Modules\Users\Services\DesignerSlugs;
use Modules\Users\Services\PublicDesignerProfile;

/** The public page of one designer (F-436 to F-442). */
final class PublicDesignerPageController
{
    public function __construct(private readonly DesignerShowcase $showcase) {}

    public function show(Request $request, string $slug): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $data = $request->validate(['tag' => ['sometimes', 'nullable', 'string', 'max:60']]);
        $profile = $this->designer($locale, $slug);
        if ($profile->slug !== $slug) {
            return $this->reply(['redirect' => $profile->slug]);
        }
        $id = (int) $profile->id;
        $tag = $this->showcase->tag($id, $data['tag'] ?? null);
        $day = now('Asia/Tehran')->toDateString();
        DB::table('designer_profile_views')->insertOrIgnore(['designer_id' => $id, 'day' => $day, 'views' => 0]);
        DB::table('designer_profile_views')->where('designer_id', $id)->where('day', $day)->increment('views');
        $totals = $this->showcase->counts($locale, $id);
        $collections = $this->showcase->collections($locale, $id);
        $avatar = (new User(['avatar_id' => $profile->avatar_id]))->getAvatarForApi();
        $description = CatalogHtmlSanitizer::forDisplay($profile->description);
        $summary = trim(preg_replace('/\s+/u', ' ', html_entity_decode(strip_tags(str_replace('<', ' <', $description ?? '')), ENT_QUOTES | ENT_HTML5, 'UTF-8')));
        $seo = DesignerSeo::overrides($id)[$locale->locale] ?? [];
        $published = array_sum($totals) > 0;

        $alternates = DB::table('languages')->where('is_active', true)->pluck('code')->mapWithKeys(function ($code) use ($id) {
            $row = PublicDesignerProfile::query(new ContentLocale($code))->where('users.id', $id)
                ->selectRaw(PublicDesignerProfile::slug().' AS slug')->first();

            return $row ? [$code => $row->slug] : [];
        });

        return $this->reply([
            'profile' => [
                'id' => $id, 'slug' => $profile->slug, 'name' => $profile->name, 'description' => $description,
                'avatar' => $avatar ? ['url' => $avatar['url']] : null,
                'links' => array_slice((array) json_decode($profile->artist_links ?? '[]', true), 0, 3),
                'specialties' => array_slice((array) json_decode($profile->artist_specialties ?? '[]', true), 0, 3),
            ],
            'locales' => $alternates,
            'totals' => $totals,
            'counts' => ($tag ? $this->showcase->counts($locale, $id, $tag['products']) : $totals) + ['collections' => count($collections)],
            'tag' => $tag['name'] ?? null,
            'collections' => $collections,
            'seo' => [
                'title' => $seo['title'] ?? null ?: $profile->name,
                'description' => $seo['description'] ?? null ?: ($summary !== '' ? Str::limit($summary, 160, '…') : null),
                'image' => $seo['image'] ?? null ?: ($avatar['url'] ?? null),
                // A page without published work is reached by its link only (F-442).
                'indexable' => $published,
            ],
        ]);
    }

    public function works(Request $request, string $slug): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $data = $request->validate([
            'tab' => ['required', Rule::in(['products', 'designs'])],
            'sort' => ['sometimes', Rule::in(DesignerShowcase::SORTS)],
            'category' => ['sometimes', 'nullable', 'string', 'max:200'],
            'tag' => ['sometimes', 'nullable', 'string', 'max:60'],
            'page' => ['sometimes', 'integer', 'min:1', 'max:10000'],
        ]);
        $id = (int) $this->designer($locale, $slug)->id;
        $tag = $this->showcase->tag($id, $data['tag'] ?? null);
        $day = now('Asia/Tehran')->toDateString();
        DB::table('designer_profile_views')->insertOrIgnore(['designer_id' => $id, 'day' => $day, 'views' => 0]);
        DB::table('designer_profile_views')->where('designer_id', $id)->where('day', $day)->increment('views');

        return $this->reply($this->showcase->works($locale, $id, $data['tab'], $data['sort'] ?? 'newest',
            $data['category'] ?? null, (int) ($data['page'] ?? 1), $tag['products'] ?? null));
    }

    public function sitemap(Request $request, DesignerDirectory $directory): JsonResponse
    {
        return $this->reply($directory->addresses(ContentLocale::fromRequest($request)));
    }

    private function designer(ContentLocale $locale, string $slug): object
    {
        $id = DesignerSlugs::owner($slug);
        $profile = $id === null ? null : PublicDesignerProfile::query($locale)->where('users.id', $id)
            ->select('users.id', 'users.avatar_id', 'users.artist_links', 'users.artist_specialties', 'dt.description')
            ->selectRaw(PublicDesignerProfile::name().' AS name')->selectRaw(PublicDesignerProfile::slug().' AS slug')->first();
        abort_unless($profile, 404);

        return $profile;
    }

    private function reply(array $data): JsonResponse
    {
        return response()->json(['data' => $data])->header('Cache-Control', 'no-store');
    }
}
