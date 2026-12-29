<?php

namespace Modules\Catalog\Services;

use App\Services\MarketplaceSettings;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\CatalogCollection;

/** The publishing limits of collections (F-452, F-453). */
final class CollectionRules
{
    /** A collection is first published with at least this many published ready products. */
    public const MINIMUM_PRODUCTS = 3;

    public static function limit(): int
    {
        return (int) MarketplaceSettings::read()['values']['collection_limit'];
    }

    /** Collections that take one of the designer's places: live, or waiting to go live. */
    public static function active(int $designer): Builder
    {
        return CatalogCollection::query()->ownedByDesigner($designer)->where('is_active', true)->where('is_blocked', false)
            ->where(fn (Builder $state) => $state->whereNotNull('published_at')->orWhere('review_status', 'pending'));
    }

    /** The calling transaction must hold the designer's row, so two requests cannot both take the last place. */
    public static function assertRoom(int $designer, int $except): void
    {
        if (self::active($designer)->whereKeyNot($except)->lockForUpdate()->count() >= self::limit()) {
            throw ValidationException::withMessages(['limit' => 'The active collection limit was reached.']);
        }
    }

    public static function publishedMembers(CatalogCollection $collection): int
    {
        return $collection->products()->whereIn('products.id', ProductOffer::visibleProducts()->select('products.id'))->count();
    }

    public static function assertComplete(CatalogCollection $collection, ?string $image): void
    {
        if (self::publishedMembers($collection) < self::MINIMUM_PRODUCTS) {
            throw ValidationException::withMessages(['product_ids' => 'At least three published products are needed to publish.']);
        }
        if (!$image) {
            throw ValidationException::withMessages(['image' => 'A cover is needed to publish.']);
        }
    }
}
