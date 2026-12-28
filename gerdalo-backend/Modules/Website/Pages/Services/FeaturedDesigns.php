<?php

namespace Modules\Website\Pages\Services;

use App\Services\ContentLocale;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\StudioWork;
use Modules\Catalog\Services\ProductOffer;

/** Admin-picked popular designs: needs customization permission and at least three published products. */
final class FeaturedDesigns
{
    public const MINIMUM_PRODUCTS = 3;

    private function links(array $workIds): Collection
    {
        return ProductOffer::visibleProducts()->join('studio_work_products as swp', 'swp.product_id', 'products.id')
            ->whereIn('swp.studio_work_id', $workIds)->where('swp.stopped', false)
            ->orderBy('products.published_at')->orderBy('products.id')
            ->get(['swp.studio_work_id', 'swp.customizable', 'swp.snapshot', 'swp.product_model_id', 'products.id',
                'products.slug', 'products.name', 'products.main_image_url', 'products.design_version_id'])
            ->groupBy('studio_work_id');
    }

    private function activeDesigners(array $ids): Collection
    {
        return DB::table('users')->whereIn('id', $ids)->where('designer_status', 'approved')
            ->where('is_active', true)->whereNull('deleted_at')->pluck('id');
    }

    /** Every approved work with the reason it cannot be picked, or null. */
    public function candidates(): array
    {
        $works = StudioWork::whereNotNull('approved')->orderByDesc('id')->limit(500)->get(['id', 'name', 'designer_id']);
        $links = $this->links($works->modelKeys());
        $active = $this->activeDesigners($works->pluck('designer_id')->all());

        return $works->map(function (StudioWork $work) use ($links, $active) {
            $rows = $links->get($work->id, collect());

            return ['id' => $work->id, 'name' => $work->name, 'products' => $rows->count(), 'reason' => match (true) {
                !$active->contains($work->designer_id) => 'designer',
                !$rows->contains(fn ($row) => (bool) $row->customizable) => 'permission',
                $rows->count() < self::MINIMUM_PRODUCTS => 'products',
                default => null,
            }];
        })->values()->all();
    }

    public function cards(array $ids, ContentLocale $locale): array
    {
        $works = StudioWork::whereKey($ids)->get(['id', 'name', 'designer_id'])->keyBy('id');
        $links = $this->links($works->keys()->all());
        $active = $this->activeDesigners($works->pluck('designer_id')->all());
        $topics = DB::table('studio_topics')->get()->keyBy('id');
        $designers = DB::table('content_translations')->whereIn('designer_id', $works->pluck('designer_id'))
            ->where('status', 'published')->whereNotNull('name')->get(['designer_id', 'locale', 'name', 'slug'])->groupBy('designer_id');
        $names = DB::table('content_translations')->whereIn('product_id', $links->flatten(1)->pluck('id'))
            ->where('locale', $locale->locale)->where('status', 'published')->pluck('name', 'product_id');
        $models = DB::table('product_models')->whereIn('id', $links->flatten(1)->pluck('product_model_id'))->pluck('slug', 'id');

        return collect($ids)->map(function ($id) use ($works, $links, $active, $topics, $designers, $names, $models, $locale) {
            $work = $works->get($id);
            $rows = $links->get($id, collect());
            $source = $rows->first(fn ($row) => (bool) $row->customizable);
            if (!$work || !$source || !$active->contains($work->designer_id) || $rows->count() < self::MINIMUM_PRODUCTS) return null;
            $snapshot = json_decode($source->snapshot, true);
            $topic = function (string $kind) use ($snapshot, $topics, $locale) {
                $row = $topics->get($snapshot[$kind] ?? null);
                while ($row?->merged_into) $row = $topics->get($row->merged_into);
                return $row ? ($row->{$locale->locale} ?? $row->fa) : null;
            };
            $translations = $designers->get($work->designer_id, collect());
            $designer = $translations->firstWhere('locale', $locale->locale) ?? $translations->first();

            return ['id' => $work->id,
                'title' => $locale->locale === 'en' ? ($snapshot['english'] ?? $snapshot['name'] ?? $work->name) : ($snapshot['name'] ?? $work->name),
                'image' => '/api/v1/studio-gallery/'.$source->design_version_id,
                'model' => $models[$source->product_model_id] ?? '', 'source' => (int) $source->design_version_id,
                'style' => $topic('style'), 'topic' => $topic('topic'),
                'designer' => $designer ? ['name' => $designer->name, 'slug' => $designer->slug] : null,
                'products' => $rows->take(self::MINIMUM_PRODUCTS)->map(fn ($row) => [
                    'slug' => $row->slug, 'name' => $names[$row->id] ?? $row->name, 'image' => $row->main_image_url,
                ])->values()->all()];
        })->filter()->values()->all();
    }
}
