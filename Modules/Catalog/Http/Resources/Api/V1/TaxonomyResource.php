<?php

namespace Modules\Catalog\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Models\CatalogTaxonomy;

/** @mixin CatalogTaxonomy */
final class TaxonomyResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $entry = $this->resource;

        return $entry->only(['id', 'designer_id', 'is_active', 'is_blocked', 'position', 'version', 'created_at', 'updated_at', 'products_count', 'public_count']) + [
            'designer' => $entry->designer,
            'image_url' => $entry->image_path ? Storage::disk(config('catalog.images.disk'))->url($entry->image_path) : null,
            'translations' => (object) $entry->translationMap($entry->translations),
        ];
    }
}
