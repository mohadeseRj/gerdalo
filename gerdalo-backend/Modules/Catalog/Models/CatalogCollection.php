<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Relations\BelongsToMany;

final class CatalogCollection extends CatalogTaxonomy
{
    protected $table = 'catalog_collections';

    public const TYPE = 'collection';

    protected $casts = ['is_active' => 'boolean', 'is_blocked' => 'boolean', 'version' => 'integer',
        'proposal' => 'array', 'seo' => 'array', 'published_at' => 'datetime', 'submitted_at' => 'datetime',
        'opened_at' => 'datetime', 'starts_at' => 'datetime', 'ends_at' => 'datetime'];

    public function products(): BelongsToMany
    {
        return parent::products()->withPivot('position')->orderByPivot('position')->orderBy('products.id');
    }
}
