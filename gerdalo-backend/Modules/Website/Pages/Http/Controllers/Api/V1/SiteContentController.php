<?php

namespace Modules\Website\Pages\Http\Controllers\Api\V1;

use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\RasterImage;
use Modules\Website\Pages\Services\FeaturedDesigns;
use Modules\Website\Pages\Services\SiteContent;

class SiteContentController
{
    public function __construct(private FeaturedDesigns $designs) {}

    public function show(Request $request, string $key): JsonResponse
    {
        return $this->localized($request, $key, 'published');
    }

    public function preview(Request $request, string $key): JsonResponse
    {
        return $this->localized($request, $key, 'draft');
    }

    public function featured(Request $request): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);

        return response()->json($this->designs->cards(SiteContent::row('home')['published']['featured'] ?? [], $locale))
            ->header('Cache-Control', 'no-store');
    }

    private function localized(Request $request, string $key, string $version): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $content = SiteContent::row($key)[$version];
        $featured = $content['featured'] ?? [];
        unset($content['featured']);
        if ($key === 'product') {
            $content['raw_benefits'] = array_values(array_filter($content['benefits'] ?? [], fn ($benefit) => empty($benefit['ready_only'])));
        }
        $content = SiteContent::localize($content, $locale->locale, \App\Models\Language::defaultCode());
        if ($key === 'home' && $version === 'draft') $content['featured'] = $this->designs->cards($featured, $locale);

        return response()->json($content)->header('Cache-Control', 'no-store');
    }

    public function edit(string $key): JsonResponse
    {
        return response()->json(SiteContent::row($key) + ($key === 'home' ? ['candidates' => $this->designs->candidates()] : []))
            ->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request, string $key): JsonResponse
    {
        $current = SiteContent::row($key);
        $data = $request->validate(['version' => 'required|integer', 'content' => 'required|array'] + SiteContent::rules($key));
        // Validated input drops unknown keys; "featured" and empty lists still have to exist.
        $content = $data['content'] ?? [];
        if ($key === 'home') {
            $content['featured'] = array_map('intval', $content['featured'] ?? []);
            $content['studio'] = ($content['studio'] ?? []) + ['designs' => [], 'products' => []];
            $this->assertEligible(array_diff($content['featured'], $current['draft']['featured'] ?? []));
        }
        if ($key === 'product') $content += ['benefits' => [], 'shipping' => [], 'print_guide' => ['fa' => '', 'en' => '']];
        $saved = DB::table('site_contents')->where('key', $key)->where('version', $data['version'])->update([
            'draft' => json_encode($this->ordered($content, $current['draft']), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'version' => $data['version'] + 1,
        ]);
        abort_unless($saved, 409, 'این محتوا هم‌زمان تغییر کرده است. صفحه را تازه کنید.');

        return $this->edit($key);
    }

    /** Keeps the {fa, en} key order that marks a bilingual text. */
    private function ordered(mixed $value, mixed $template): mixed
    {
        if (!is_array($value)) return $value;
        if (!array_is_list($value) && !array_diff(array_keys($value), ['fa', 'en'])) {
            return ['fa' => $value['fa'] ?? null, 'en' => $value['en'] ?? null];
        }
        foreach ($value as $name => $item) $value[$name] = $this->ordered($item, $template[$name] ?? null);

        return $value;
    }

    public function publish(Request $request, string $key): JsonResponse
    {
        $data = $request->validate(['version' => 'required|integer']);
        DB::transaction(function () use ($key, $data) {
            $row = DB::table('site_contents')->where('key', $key)->lockForUpdate()->first();
            abort_unless($row && (int) $row->version === (int) $data['version'], 409, 'این محتوا هم‌زمان تغییر کرده است. صفحه را تازه کنید.');
            if ($key === 'home') $this->assertEligible(json_decode($row->draft, true)['featured'] ?? []);
            DB::table('site_contents')->where('key', $key)->update(['published' => $row->draft, 'published_at' => now()]);
        });

        return $this->edit($key);
    }

    private function assertEligible(array $added): void
    {
        if (!$added) return;
        $candidates = collect($this->designs->candidates())->keyBy('id');
        foreach ($added as $id) {
            if (!$candidates->has($id) || $candidates[$id]['reason'] !== null) {
                throw ValidationException::withMessages(['content.featured' => 'این طرح شرایط انتخاب را ندارد.']);
            }
        }
    }

    public function upload(Request $request): JsonResponse
    {
        $request->validate(['image' => 'required|file|max:5120']);
        $name = Str::uuid().'.webp';
        abort_unless(Storage::disk('public')->put('site/'.$name, RasterImage::catalogPreview($request->file('image'))), 500);

        return response()->json(['url' => '/api/v1/site-media/'.$name], 201);
    }

    // Served through the API so the editor can read the bytes across origins.
    public function media(string $file)
    {
        abort_unless(Storage::disk('public')->exists('site/'.$file), 404);

        return Storage::disk('public')->response('site/'.$file, $file, [
            'Cache-Control' => 'public, max-age=31536000, immutable', 'Content-Type' => 'image/webp', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
