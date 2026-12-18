<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class DesignVersion extends Model
{
    public const UPDATED_AT = null;
    public const REVIEW_STATES = ['draft', 'pending_review', 'approved', 'rejected', 'inactive'];
    public const UNAVAILABLE_STATES = ['draft', 'rejected', 'inactive'];
    protected $guarded = ['id'];
    protected $hidden = ['original_path', 'preview_path'];
    protected $casts = ['review_share_toman' => 'integer'];

    public function design(): BelongsTo
    {
        return $this->belongsTo(Design::class);
    }

    public function printModels(): BelongsToMany
    {
        return $this->belongsToMany(ProductModel::class, 'design_version_models');
    }

    public function allowsModels(array $ids): bool
    {
        return $this->review_share_toman === null
            || $this->printModels()->whereIntegerInRaw('product_models.id', $ids)->count() === count($ids);
    }
}
