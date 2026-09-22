<?php

namespace Modules\Auth\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;

class CleanupExpiredPasswordResets extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'auth:cleanup-password-resets';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Delete expired password reset tokens';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $expiryMinutes = config('auth.passwords.users.expire', 60);
        $expiryTime = Carbon::now()->subMinutes($expiryMinutes);

        $deleted = DB::table('password_reset_tokens')
            ->where('created_at', '<', $expiryTime)
            ->delete();

        $this->info("Deleted {$deleted} expired password reset token(s).");

        return Command::SUCCESS;
    }
}
