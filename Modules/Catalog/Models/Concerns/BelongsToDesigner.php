<?php

namespace Modules\Catalog\Models\Concerns;

use Illuminate\Database\Eloquent\Builder;

trait BelongsToDesigner
{
    public function scopeOwnedByDesigner(Builder $query, ?int $designerId): Builder
    {
        return $query->where($query->qualifyColumn('designer_id'), $designerId);
    }
}
