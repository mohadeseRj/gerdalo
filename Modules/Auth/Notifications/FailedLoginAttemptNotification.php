<?php

namespace Modules\Auth\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class FailedLoginAttemptNotification extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * Create a new notification instance.
     */
    public function __construct(
        private readonly string $ipAddress,
        private readonly string $userAgent,
        private readonly string $attemptedAt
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
            ->subject('Security Alert: Multiple Failed Login Attempts')
            ->greeting('Hello ' . $notifiable->first_name . ',')
            ->line('We detected multiple failed login attempts on your account.')
            ->line('**Details:**')
            ->line('IP Address: ' . $this->ipAddress)
            ->line('Browser/Device: ' . $this->userAgent)
            ->line('Time: ' . $this->attemptedAt)
            ->line('If this was you, you can safely ignore this email. If you did not attempt to log in, we recommend changing your password immediately.')
            ->action('Reset Password', url(config('app.frontend_url') . '/authentication/forgot-password'))
            ->line('Thank you for using our application!');
    }

    /**
     * Get the array representation of the notification.
     *
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return [
            'ip_address' => $this->ipAddress,
            'user_agent' => $this->userAgent,
            'attempted_at' => $this->attemptedAt,
        ];
    }
}
