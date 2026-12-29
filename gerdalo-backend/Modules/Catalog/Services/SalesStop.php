<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;

/** The general manager's temporary stop of new orders (F-229, F-426). Orders made before stay payable. */
final class SalesStop
{
    public static function message(): ?string
    {
        return DB::table('marketplace_settings')->where('id', 1)->value('sales_stop_message');
    }

    /**
     * The message while an order is being written. The shared lock is kept until that order is
     * committed, so no order can slip in after the stop was confirmed.
     */
    public static function lockedMessage(): ?string
    {
        return DB::table('marketplace_settings')->where('id', 1)->sharedLock()->value('sales_stop_message');
    }

    /** Null resumes selling. Each change is kept with its time and the manager's name. */
    public static function set(User $actor, ?string $message): void
    {
        DB::transaction(function () use ($actor, $message) {
            $old = DB::table('marketplace_settings')->where('id', 1)->lockForUpdate()->value('sales_stop_message');
            if ($old === $message) return;
            DB::table('marketplace_settings')->where('id', 1)->update(['sales_stop_message' => $message]);
            LogService::audit($actor, 'settings', $message === null ? 'sales.resumed' : 'sales.stopped', ['message' => $message ?? $old]);
        }, 3);
    }
}
