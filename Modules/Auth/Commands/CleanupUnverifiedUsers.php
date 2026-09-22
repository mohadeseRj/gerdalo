<?php

namespace Modules\Auth\Commands;

use Illuminate\Console\Command;
use Modules\Users\Models\User;
use Carbon\Carbon;

class CleanupUnverifiedUsers extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'auth:cleanup-unverified-users {--days=7 : Number of days after which unverified users are deleted}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Delete unverified user accounts older than specified days';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $days = (int) $this->option('days');
        $cutoffDate = Carbon::now()->subDays($days);

        $deleted = User::query()
            ->whereNull('email_verified_at')
            ->where('created_at', '<', $cutoffDate)
            ->delete();

        $this->info("Deleted {$deleted} unverified user account(s) older than {$days} days.");

        return Command::SUCCESS;
    }
}
