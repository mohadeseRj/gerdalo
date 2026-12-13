<?php

namespace Modules\Auth\Notifications;

use Illuminate\Auth\Notifications\VerifyEmail as BaseVerifyEmail;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Config;
use Modules\Auth\Models\EmailVerificationToken;

class VerifyEmailNotification extends BaseVerifyEmail implements ShouldQueue
{
    use Queueable;

    /**
     * Build the mail representation of the notification.
     */
    public function toMail(mixed $notifiable): MailMessage
    {
        $verificationUrl = $this->verificationUrl($notifiable);

        $appName = (string) config('app.name', 'Website');

        return (new MailMessage)
            ->subject('Verify Your Email Address - '.$appName)
            ->greeting('Hello '.$notifiable->first_name.',')
            ->line('Thank you for registering with '.$appName.'! Please click the button below to verify your email address.')
            ->action('Verify Email Address', $verificationUrl)
            ->line('If you did not create an account, no further action is required.');
    }

    /**
     * Get the verification URL for the given notifiable.
     */
    protected function verificationUrl(mixed $notifiable): string
    {
        // Clean up any existing expired tokens for this user
        EmailVerificationToken::where('user_id', $notifiable->getKey())
            ->where('expires_at', '<', Carbon::now())
            ->delete();

        // Delete any existing valid tokens for this user to ensure only one active token
        EmailVerificationToken::where('user_id', $notifiable->getKey())->delete();

        // Create a new verification token
        $token = EmailVerificationToken::create([
            'user_id' => $notifiable->getKey(),
            'token' => EmailVerificationToken::generateToken(),
            'expires_at' => Carbon::now()->addMinutes(Config::get('auth.verification.expire', 60)),
        ]);

        $frontendBase = rtrim((string) config('app.frontend_url'), '/');

        $designer = $notifiable->isDesigner() ? '&account=designer' : '';

        return $frontendBase.'/authentication/confirm-email?token='.$token->token.$designer;
    }
}
