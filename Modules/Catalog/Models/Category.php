<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;

class Category extends Model
{
    protected $table = 'catalog_categories';
    protected $fillable = ['name', 'slug'];
}
