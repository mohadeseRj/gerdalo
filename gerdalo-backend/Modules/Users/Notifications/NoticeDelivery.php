<?php

namespace Modules\Users\Notifications;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Modules\Users\Models\User;

final class NoticeDelivery
{
    public static function recordSmsResult(bool $success): void
    {
        $key = 'notice:sms-failures';
        if ($success) {
            Cache::forget($key);
            return;
        }
        Cache::add($key, 0, now()->addHour());
        if (Cache::increment($key) === 3) {
            rescue(fn () => NoticePublisher::admins('admin_sms_error'));
        }
    }

    public static function attempt(string $id): void
    {
        $lock = Cache::lock("notice-delivery:$id", 30);
        if (!$lock->get()) return;
        try {
            $delivery = DB::table('notice_deliveries')->where('notice_id', $id)->first();
            if (!$delivery || in_array($delivery->status, ['sent', 'simulated'], true)) return;
            $notice = DB::table('notifications')->where('id', $id)->first();
            $recipient = User::where('is_active', true)->find($notice->notifiable_id);
            $data = json_decode($notice->data, true);
            $driver = "notice.channel.$delivery->channel";
            $error = 'unavailable';
            $status = 'failed';
            try {
                if ($recipient && app()->bound($driver)) {
                    $channel = app($driver);
                    if ($channel instanceof NoticeChannel && $channel->send($recipient, $data['body']['fa'], $id)) {
                        $error = null;
                        $status = $channel instanceof LocalNoticeChannel ? 'simulated' : 'sent';
                    }
                }
            } catch (\Throwable) {
                $error = 'delivery_failed';
            }
            if ($delivery->channel === 'sms') self::recordSmsResult($error === null);
            DB::table('notice_deliveries')->where('notice_id', $id)->update([
                'status' => $status, 'error' => $error,
                'attempts' => $delivery->attempts + 1, 'updated_at' => now(),
            ]);
        } finally {
            $lock->release();
        }
    }
}
