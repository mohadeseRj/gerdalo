<?php

namespace Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Catalog\Models\Concerns\BelongsToDesigner;
use Modules\Users\Models\User;

class Design extends Model
{
    use BelongsToDesigner;

    protected $fillable = ['designer_id', 'product_type'];

    public function designer(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }

    public function versions(): HasMany
    {
        return $this->hasMany(DesignVersion::class);
    }
}
