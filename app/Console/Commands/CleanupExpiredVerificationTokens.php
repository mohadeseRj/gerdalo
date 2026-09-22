<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Modules\Auth\Models\EmailVerificationToken;

class CleanupExpiredVerificationTokens extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'auth:cleanup-verification-tokens';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Clean up expired email verification tokens';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $deletedCount = EmailVerificationToken::where('expires_at', '<', Carbon::now())->delete();

        $this->info("Cleaned up {$deletedCount} expired email verification tokens.");

        return self::SUCCESS;
    }
}
