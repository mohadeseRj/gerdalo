<?php

namespace Modules\Users\Notifications;

use Modules\Users\Models\User;

interface NoticeChannel
{
    public function send(User $recipient, string $message, string $id): bool;
}
