<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DesignVersion extends Model
{
    public const UPDATED_AT = null;
    protected $guarded = ['id'];
    protected $hidden = ['original_path', 'preview_path'];

    public function design(): BelongsTo
    {
        return $this->belongsTo(Design::class);
    }
}
