<?php

namespace Modules\Users\Models;

use Illuminate\Database\Eloquent\Model;

final class MarketplaceNoticeDispatch extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'sender_id', 'payload_hash', 'sent_count'];

    protected $casts = ['sender_id' => 'integer', 'sent_count' => 'integer'];
}
