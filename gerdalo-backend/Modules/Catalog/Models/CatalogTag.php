<?php

namespace Modules\Catalog\Models;

final class CatalogTag extends CatalogTaxonomy
{
    protected $table = 'catalog_tags';

    public const TYPE = 'tag';
}
