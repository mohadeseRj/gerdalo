<?php

namespace Modules\Catalog\Services\Feedback;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\ProductOffer;

/** What a review or a question is about: a ready product ("ready") or a raw model ("raw"). */
final class Subjects
{
    public const TYPES = ['ready', 'raw'];

    public static function isPublic(string $type, int $id): bool
    {
        return $type === 'ready'
            ? ProductOffer::visibleProducts()->where('products.id', $id)->exists()
            : ProductModel::publishedRaw()->where('studio_generated', false)->whereKey($id)->exists();
    }

    /**
     * @param iterable<object> $rows rows with subject_type and subject_id
     * @return array<string, array{name: string, slug: string|null}> keyed "type:id"; the slug only while it has a page
     */
    public static function names(iterable $rows, string $locale): array
    {
        $ids = collect($rows)->groupBy('subject_type')->map(fn ($group) => $group->pluck('subject_id')->unique()->values()->all());
        $result = [];
        if ($ready = $ids->get('ready', [])) {
            $visible = ProductOffer::visibleProducts()->whereIn('products.id', $ready)->pluck('products.id')->flip();
            $texts = DB::table('content_translations')->whereIn('product_id', $ready)->get(['product_id', 'locale', 'name', 'slug', 'status']);
            foreach ($texts->groupBy('product_id') as $id => $group) {
                $own = $group->firstWhere('locale', $locale);
                $result["ready:$id"] = [
                    'name' => (string) (($own ?? $group->first())->name),
                    'slug' => isset($visible[$id]) && $own?->status === 'published' ? $own->slug : null,
                ];
            }
        }
        if ($raw = $ids->get('raw', [])) {
            $visible = ProductModel::publishedRaw()->where('studio_generated', false)->whereKey($raw)->pluck('slug', 'id');
            $texts = DB::table('catalog_raw_model_translations')->whereIn('product_model_id', $raw)->get(['product_model_id', 'locale', 'name']);
            foreach ($texts->groupBy('product_model_id') as $id => $group) {
                $own = $group->firstWhere('locale', $locale);
                $result["raw:$id"] = [
                    'name' => (string) (($own ?? $group->first())->name),
                    'slug' => $own ? $visible->get($id) : null,
                ];
            }
        }

        return $result;
    }

    /** The name shown beside a review or a question; a phone number never comes out of it. */
    public static function displayName(?string $first, ?string $last, string $locale): string
    {
        $clean = fn (?string $value) => trim(preg_replace('/\+?[0-9۰-۹٠-٩][0-9۰-۹٠-٩ \-]{5,}/u', '', (string) $value));
        $first = $clean($first);
        $last = $clean($last);
        if ($first === '') return $locale === 'en' ? 'Gerdalo customer' : 'کاربر گردالو';

        return $last === '' ? $first : $first.' '.mb_substr($last, 0, 1).'.';
    }
}
