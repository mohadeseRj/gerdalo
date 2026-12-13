<?php

namespace Modules\Users\Models;

use Illuminate\Database\Eloquent\Model;

class UserLevel extends Model
{
    protected $fillable = [
        'name',
    ];

    protected $casts = [
        'id' => 'integer',
    ];

    /**
     * Get users with this level
     */
    public function users()
    {
        return $this->hasMany(User::class, 'user_level_id');
    }
}