<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Schedule::call(function () {
    \Illuminate\Support\Facades\DB::table('notifications')
        ->where('type', \Modules\Users\Notifications\MarketplaceNotice::TYPE)
        ->where('created_at', '<=', now()->subDays(90))->delete();
})->name('marketplace-notice-retention')->daily();

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');
