<?php

namespace Modules\Users\Notifications;

use Illuminate\Notifications\Notification;

final class MarketplaceNotice extends Notification
{
    public const TYPE = 'marketplace_notice';
    public const ANNOUNCEMENT = 'announcement';
    public const SELLER_APPROVED = 'seller_approved';
    public const SELLER_REJECTED = 'seller_rejected';

    public function __construct(private string $kind, private ?string $message = null) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function databaseType(object $notifiable): string
    {
        return self::TYPE;
    }

    public function toDatabase(object $notifiable): array
    {
        return ['kind' => $this->kind, 'message' => $this->message];
    }
}
