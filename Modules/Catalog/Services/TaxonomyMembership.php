<?php

namespace Modules\Catalog\Services;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Models\Product;

final class TaxonomyMembership
{
    public static function candidates(?int $designerId): Builder
    {
        return Product::query()->when($designerId !== null, fn (Builder $query) => $query->where('designer_id', $designerId));
    }

    // The calling transaction must hold a lock on the entry before replacing membership.
    public static function sync(CatalogTaxonomy $entry, array $productIds): void
    {
        if (count($productIds) !== self::candidates($entry->designer_id)->whereKey($productIds)->count()) {
            throw ValidationException::withMessages(['product_ids' => 'One or more products are unavailable for this owner.']);
        }

        $pivot = $entry::TYPE === 'collection'
            ? array_combine($productIds, array_map(fn (int $position) => ['position' => $position], array_keys($productIds)))
            : $productIds;
        $entry->products()->sync($pivot);
    }
}
