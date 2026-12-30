<?php

namespace Modules\Website\Contact\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Contact extends Model
{
    use SoftDeletes;

    protected $table = 'contacts';

    protected $fillable = [
        'name',
        'email',
        'company_name',
        'phone_number',
        'body',
        'order_number',
        'user_id',
        'topic',
        'reply_channel',
        'designer_name',
        'ip_address',
        'read_at',
        'replied_at',
        'admin_notes',
    ];

    protected $casts = [
        'read_at' => 'datetime',
        'replied_at' => 'datetime',
        'deleted_at' => 'datetime',
    ];

    public function scopeUnread($query)
    {
        return $query->whereNull('read_at')->whereNull('replied_at');
    }

    public function scopeRead($query)
    {
        return $query->whereNotNull('read_at')->whereNull('replied_at');
    }

    public function scopeReplied($query)
    {
        return $query->whereNotNull('replied_at');
    }
}
