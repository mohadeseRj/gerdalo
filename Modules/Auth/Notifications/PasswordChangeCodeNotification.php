<?php

namespace Modules\Auth\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class PasswordChangeCodeNotification extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * Create a new notification instance.
     */
    public function __construct(
        public string $code
    ) {}

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    /**
     * Get the mail representation of the notification.
     */
    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Your password change verification code')
            ->greeting('Hello ' . $notifiable->first_name . ',')
            ->line('You have requested to change your password. Use the following 5-digit code to complete the change:')
            ->line($this->code)
            ->line('This code expires in 15 minutes. Do not share it with anyone.')
            ->line('If you did not request a password change, please ignore this email and ensure your account is secure.');
    }
}
