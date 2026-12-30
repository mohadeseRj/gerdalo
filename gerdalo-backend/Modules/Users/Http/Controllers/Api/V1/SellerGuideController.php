<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Services\ContentLocale;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Log\Services\LogService;
use Modules\Users\Services\DesignerDirectory;
use Modules\Users\Support\DesignerTerms;

final class SellerGuideController
{
    private static function latest(string $kind = 'guide', bool $published = true): ?array
    {
        $row = DB::table('seller_guide_versions')->where('published', $published)->where('content->kind', $kind)
            ->latest('id')->value('content');
        return $row ? json_decode($row, true, flags: JSON_THROW_ON_ERROR) : null;
    }

    public static function amount(): int
    {
        return self::latest('fee')['amount'] ?? 0;
    }

    public function show(Request $request, DesignerTerms $terms, DesignerDirectory $directory)
    {
        $locale = ContentLocale::fromRequest($request);
        $current = $terms->current();
        $cards = $directory->guide($request, $locale);
        $published = self::latest();
        $guide = $published[$locale->locale] ?? $published['fa'] ?? null;
        if ($guide && $locale->locale === 'en') {
            foreach (['steps', 'benefits', 'questions', 'answers'] as $key) {
                foreach ($guide[$key] as $idx => $text) {
                    if (blank($text)) $guide[$key][$idx] = $published['fa'][$key][$idx];
                }
            }
            foreach (['title', 'intro', 'cta', 'how', 'why', 'faq', 'designers', 'seeAll'] as $key) {
                if (blank($guide[$key] ?? null) && filled($published['fa'][$key] ?? null)) {
                    $guide[$key] = $published['fa'][$key];
                }
            }
            foreach ($published['fa']['lessons'] ?? [] as $idx => $lesson) {
                foreach (['title', 'description', 'url'] as $key) {
                    if (blank($guide['lessons'][$idx][$key] ?? null)) $guide['lessons'][$idx][$key] = $lesson[$key];
                }
            }
        }
        if ($guide) unset($guide['terms']);
        return response()->json([
            'guide' => $guide,
            'fee' => self::amount(), 'version' => $current?->version,
            'terms' => $locale->locale === 'en' ? ($current->body_en ?? $current?->body) : $current?->body,
            'translated' => $locale->locale === 'fa' || filled($current->body_en ?? null),
            'cards' => count($cards) >= 3 ? $cards : [],
        ])->header('Cache-Control', 'no-store');
    }

    public function admin(DesignerTerms $terms)
    {
        $versions = DB::table('seller_guide_versions')->where('content->kind', 'guide')
            ->latest('id')->get(['id', 'published', 'created_at']);
        $draft = $versions->first()?->published ? null : self::latest('guide', false);
        return response()->json(['draft' => $draft, 'published' => self::latest(),
            'terms' => $terms->current(), 'fee' => self::amount(), 'versions' => $versions,
            'terms_history' => DB::table('designer_terms_versions')->orderByDesc('version')->get()])
            ->header('Cache-Control', 'private, no-store');
    }

    public function save(Request $request)
    {
        $rules = ['published' => 'required|boolean', 'fa' => 'required|array', 'en' => 'nullable|array',
            'revision' => 'sometimes|integer|min:0'];
        foreach (['fa', 'en'] as $lang) {
            $required = $lang === 'fa' ? 'required' : 'nullable';
            $rules["$lang.title"] = "$required|string|max:150";
            $rules["$lang.intro"] = "$required|string|max:400";
            foreach (['cta', 'how', 'why', 'faq', 'designers', 'seeAll'] as $key) {
                $rules["$lang.$key"] = 'sometimes|nullable|string|max:120';
            }
            $rules["$lang.steps"] = 'required_with:'.$lang.'|array|list|size:4';
            $rules["$lang.benefits"] = 'required_with:'.$lang.'|array|list|size:5';
            $rules["$lang.questions"] = 'required_with:'.$lang.'|array|list|size:6';
            $rules["$lang.answers"] = 'required_with:'.$lang.'|array|list|size:6';
            foreach (['steps', 'benefits', 'questions', 'answers'] as $key) $rules["$lang.$key.*"] = "$required|string|max:500";
            $rules["$lang.lessons"] = 'sometimes|array|list|max:50';
            $rules["$lang.lessons.*"] = 'array:title,description,url';
            $rules["$lang.lessons.*.title"] = "$required|string|max:150";
            $rules["$lang.lessons.*.description"] = "$required|string|max:1000";
            $rules["$lang.lessons.*.url"] = "$required|url:http,https|max:500";
            $rules["$lang.terms"] = 'nullable|string|max:30000';
        }
        $data = $request->validate($rules);
        DB::transaction(function () use ($request, $data) {
            DB::table('designer_terms_versions')->orderByDesc('version')->lockForUpdate()->first();
            $last = DB::table('seller_guide_versions')->where('content->kind', 'guide')->latest('id')->value('id');
            abort_if(isset($data['revision']) && (int) $data['revision'] !== (int) $last, 409);
            $before = self::latest();
            $this->record($request, ['kind' => 'guide'] + $data, $data['published']);
            if ($data['published'] && (($before['fa']['lessons'] ?? []) !== ($data['fa']['lessons'] ?? [])
                || ($before['en']['lessons'] ?? []) !== ($data['en']['lessons'] ?? []))) {
                $this->notifyDesigners('training');
            }
            if ($data['published'] && filled($data['fa']['terms'] ?? null)) {
                $latest = DB::table('designer_terms_versions')->orderByDesc('version')->lockForUpdate()->first();
                $fa = $data['fa']['terms'];
                $en = $data['en']['terms'] ?? null;
                if (!$latest || $latest->body !== $fa || $latest->body_en !== $en) {
                    $this->notifyDesigners('rules');
                    DB::table('designer_terms_versions')->insert(['version' => ($latest->version ?? 0) + 1,
                        'body' => $fa, 'body_en' => $en, 'effective_at' => now()]);
                }
            }
        });
        return $this->admin(new DesignerTerms());
    }

    public function fee(Request $request)
    {
        $amount = $request->validate(['amount' => 'required|integer|min:0|max:9007199254740991'])['amount'];
        DB::transaction(fn () => $this->record($request, ['kind' => 'fee', 'amount' => (int) $amount], true));
        return response()->json(['fee' => self::amount()]);
    }

    private function notifyDesigners(string $event): void
    {
        DB::afterCommit(function () use ($event) {
            \Modules\Users\Models\User::query()->designers()->where('designer_status', 'approved')
                ->where('is_active', true)->eachById(fn ($owner) => rescue(fn () =>
                    \Modules\Users\Notifications\NoticePublisher::publish($owner, $event)));
        });
    }

    private function record(Request $request, array $data, bool $published): void
    {
        DB::table('seller_guide_versions')->insert(['content' => json_encode($data, JSON_THROW_ON_ERROR),
            'actor_id' => $request->user()->id, 'published' => $published, 'created_at' => now(), 'updated_at' => now()]);
        LogService::audit($request->user(), 'user', 'seller.'.$data['kind'], ['published' => $published]);
    }
}
