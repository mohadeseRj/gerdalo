<?php

namespace Modules\Catalog\Policies;

use Illuminate\Database\Eloquent\Builder;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Users\Models\User;

final class TaxonomyPolicy
{
    public const PERMISSIONS = [
        'catalog.taxonomies.view' => 'View collections and tags',
        'catalog.taxonomies.create' => 'Create collections and tags',
        'catalog.taxonomies.update' => 'Edit collection and tag content',
        'catalog.taxonomies.membership' => 'Change collection and tag membership',
        'catalog.taxonomies.publish' => 'Set collection and tag translation publication',
        'catalog.taxonomies.moderate' => 'Activate and deactivate collections and tags',
        'catalog.taxonomies.image' => 'Manage collection images',
        'catalog.taxonomies.delete' => 'Delete collections and tags',
    ];

    public static function visibleTo(User $actor, string $type): Builder
    {
        return CatalogTaxonomy::forType($type)->newQuery()
            ->when(! $actor->isAdmin(), fn (Builder $query) => $query->ownedByDesigner($actor->id));
    }

    public static function authorizeChanges(User $actor, array $data, array $changes, ?array $before): void
    {
        if (!$actor->isAdmin()) {
            return;
        }
        foreach (['is_active' => 'moderate', 'is_blocked' => 'moderate', 'position' => 'update',
            'starts_at' => 'update', 'ends_at' => 'update', 'seo' => 'update', 'stop_reason' => 'moderate',
            'product_ids' => 'membership', 'image' => 'image', 'remove_image' => 'image'] as $field => $action) {
            if (array_key_exists($field, $data) && ($field === 'image' || $data[$field] != ($before[$field] ?? null))) {
                abort_unless($actor->checkPermissionTo("catalog.taxonomies.$action"), 403);
            }
        }
        foreach ($changes as $code => $row) {
            $old = $before['translations'][$code] ?? [];
            $publication = ['status' => 'draft', 'published_at' => null];
            if (array_intersect_key($row, $publication) != array_intersect_key($old + $publication, $publication)) {
                abort_unless($actor->checkPermissionTo('catalog.taxonomies.publish'), 403);
            }
            if ($before !== null && array_diff_assoc(array_diff_key($row, $publication), array_diff_key($old, $publication))) {
                abort_unless($actor->checkPermissionTo('catalog.taxonomies.update'), 403);
            }
        }
    }
}
