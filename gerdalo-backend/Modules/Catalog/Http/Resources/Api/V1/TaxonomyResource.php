<?php

namespace Modules\Catalog\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Models\CatalogCollection;
use Modules\Catalog\Models\CatalogTaxonomy;

/** @mixin CatalogTaxonomy */
final class TaxonomyResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $entry = $this->resource;

        $url = fn (?string $path) => $path ? Storage::disk(config('catalog.images.disk'))->url($path) : null;
        $collection = $entry instanceof CatalogCollection ? [
            'published_at' => $entry->published_at, 'review_status' => $entry->review_status,
            'review_note' => $entry->review_note, 'stop_reason' => $entry->stop_reason,
            'starts_at' => $entry->starts_at, 'ends_at' => $entry->ends_at, 'seo' => (object) ($entry->seo ?? []),
            'views' => (int) DB::table('catalog_collection_views')->where('collection_id', $entry->id)->sum('views'),
            // A name or cover that waits for approval; the site still shows the fields beside it.
            'proposal' => $entry->proposal ? [
                'names' => (object) ($entry->proposal['names'] ?? []),
                'image_url' => $url($entry->proposal['image'] ?? null),
            ] : null,
        ] : [];

        return $entry->only(['id', 'designer_id', 'is_active', 'is_blocked', 'position', 'version', 'created_at', 'updated_at', 'products_count', 'public_count']) + $collection + [
            'designer' => $entry->designer,
            'image_url' => $url($entry->image_path),
            'translations' => (object) $entry->translationMap($entry->translations),
        ];
    }
}
