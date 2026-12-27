<?php

namespace Modules\Users\Notifications;

use Illuminate\Support\Facades\Cache;
use Modules\Users\Models\User;

final class LocalNoticeChannel implements NoticeChannel
{
    public function __construct(private string $channel) {}

    public function send(User $recipient, string $message, string $id): bool
    {
        if (!app()->environment('local', 'testing')) return false;

        return Cache::put("notice-preview:$id", [
            'channel' => $this->channel,
            'recipient_id' => $recipient->id,
            'message' => $message,
        ], now()->addMinutes(15));
    }
}
