<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Schedule::call([\Modules\Users\Services\SellerRequests::class, 'expire'])
    ->name('seller-draft-expiration')->hourly()->withoutOverlapping();

Schedule::call([\Modules\Catalog\Services\EditorProjects::class, 'expire'])
    ->name('editor-project-expiration')->everyMinute()->withoutOverlapping();

// Frees the stock of ended reservations even when nobody opens a cart.
Schedule::call(fn () => app(\Modules\Catalog\Services\Cart::class)->sweep())
    ->name('cart-expiration')->everyMinute()->withoutOverlapping();

// Asks the gateway again about open payments and ends orders whose time ran out.
Schedule::call(fn () => app(\Modules\Catalog\Services\Payment\Payments::class)->sweep())
    ->name('payment-inquiry')->everyMinute()->withoutOverlapping();

// Asks buyers whether old parcels arrived and hands the unanswered ones to the team (F-309).
Schedule::call(fn () => app(\Modules\Catalog\Services\Orders\OrderWorkflow::class)->sweep())
    ->name('delivery-check')->hourly()->withoutOverlapping();

// Unanswered and late custom design jobs go back to the team; designers are reminded (F-356).
Schedule::call(fn () => app(\Modules\Catalog\Services\Orders\DesignJobs::class)->sweep())
    ->name('design-job-deadlines')->everyFiveMinutes()->withoutOverlapping();

// Books paid orders and frees designers' shares whose waiting time is over (F-351).
Schedule::call(fn () => app(\Modules\Users\Services\Money\Earnings::class)->sweep())
    ->name('designer-earnings')->everyFifteenMinutes()->withoutOverlapping();

// Catches stock that became orderable through publication, category activation or released reservations.
Schedule::call(fn () => \Modules\Catalog\Services\RestockRequests::dispatch())
    ->name('restock-notices')->everyMinute()->withoutOverlapping();

// Bestsellers and "bought together" follow the orders of the last 90 days (F-097, F-153).
Artisan::command('catalog:sales', fn () => app(\Modules\Catalog\Services\SalesRanking::class)->refresh())
    ->purpose('Rebuild the sales numbers of the lists');
Schedule::call(fn () => app(\Modules\Catalog\Services\SalesRanking::class)->refresh())
    ->name('sales-ranking')->dailyAt('03:30')->withoutOverlapping();

Schedule::call(function () {
    \Illuminate\Support\Facades\DB::table('notifications')
        ->where('type', \Modules\Users\Notifications\MarketplaceNotice::TYPE)
        ->where('created_at', '<=', now()->subDays(90))->delete();
})->name('marketplace-notice-retention')->daily();

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');
