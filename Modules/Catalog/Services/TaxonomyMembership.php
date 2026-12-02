<?php

namespace Modules\Catalog\Services;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Models\Product;
use Modules\Log\Models\LogEntry;
use Modules\Users\Models\User;

final class TaxonomyMembership
{
    public static function candidates(?int $designerId): Builder
    {
        return Product::query()->when($designerId !== null, fn (Builder $query) => $query->where('designer_id', $designerId));
    }

    // The calling transaction must hold a lock on the entry before replacing membership.
    public static function sync(CatalogTaxonomy $entry, array $productIds): void
    {
        if ($entry::TYPE === 'collection' && count($productIds) > config('catalog.taxonomies.collection_products')) {
            throw ValidationException::withMessages(['product_ids' => 'The collection product limit was reached.']);
        }
        if (count($productIds) !== self::candidates($entry->designer_id)->whereKey($productIds)->count()) {
            throw ValidationException::withMessages(['product_ids' => 'One or more products are unavailable for this owner.']);
        }

        $pivot = $entry::TYPE === 'collection'
            ? array_combine($productIds, array_map(fn (int $position) => ['position' => $position], array_keys($productIds)))
            : $productIds;
        $entry->products()->sync($pivot);
    }

    public static function productSelections(Product $product): array
    {
        $selection = [];
        foreach (['collection', 'tag'] as $type) {
            $model = CatalogTaxonomy::forType($type);
            $selection[$type.'_ids'] = $model->newQuery()->where('designer_id', $product->designer_id)
                ->whereHas('products', fn (Builder $query) => $query->whereKey($product->id))
                ->orderBy('id')->pluck('id')->all();
        }

        return $selection;
    }

    // Product writes already serialize with all taxonomy writes by the same designer.
    public static function syncProduct(Product $product, array $selection, User $actor): void
    {
        foreach (['collection', 'tag'] as $type) {
            $field = $type.'_ids';
            if (!array_key_exists($field, $selection)) {
                continue;
            }
            $ids = array_map('intval', $selection[$field]);
            $entries = CatalogTaxonomy::forType($type)->newQuery()->where('designer_id', $actor->id)
                ->where(fn (Builder $query) => $query->whereKey($ids)
                    ->orWhereHas('products', fn (Builder $products) => $products->whereKey($product->id)))
                ->orderBy('id')->lockForUpdate()->get();
            if (array_diff($ids, $entries->modelKeys())) {
                throw ValidationException::withMessages([$field => 'One or more entries are unavailable for this owner.']);
            }
            foreach ($entries as $entry) {
                $membership = $entry->products()->whereKey($product->id);
                $before = $membership->exists();
                $after = in_array($entry->id, $ids, true);
                if ($before === $after) {
                    continue;
                }
                if (!$after) {
                    $membership->detach($product->id);
                } elseif ($type === 'collection') {
                    $products = $entry->products();
                    if ($products->count() >= config('catalog.taxonomies.collection_products')) {
                        throw ValidationException::withMessages([$field => 'The collection product limit was reached.']);
                    }
                    $products->attach($product->id, ['position' => ($products->max('catalog_collection_product.position') ?? -1) + 1]);
                } else {
                    $membership->attach($product->id);
                }
                $entry->increment('version');
                self::audit($actor, $entry, 'membership', ['product_id' => $product->id, 'attached' => $before],
                    ['product_id' => $product->id, 'attached' => $after]);
            }
        }
    }

    public static function audit(User $actor, CatalogTaxonomy $entry, string $action, ?array $before, array $after): void
    {
        LogEntry::create([
            'type' => 'audit', 'category' => 'catalog', 'action' => 'taxonomy.'.$action,
            'actor_id' => $actor->id, 'actor_type' => 'user', 'user_type' => $actor->type,
            'subject_type' => $entry::TYPE, 'subject_id' => $entry->id, 'status' => 'success',
            'meta' => ['before' => $before, 'after' => $after],
        ]);
    }
}
