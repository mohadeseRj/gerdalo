<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Relations\BelongsToMany;

final class CatalogCollection extends CatalogTaxonomy
{
    protected $table = 'catalog_collections';

    public const TYPE = 'collection';

    public function products(): BelongsToMany
    {
        return parent::products()->withPivot('position')->orderByPivot('position')->orderBy('products.id');
    }
}
