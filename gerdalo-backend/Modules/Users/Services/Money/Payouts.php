<?php

namespace Modules\Users\Services\Money;

use App\Services\MarketplaceSettings;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use App\Exceptions\CodedError;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;

/** Withdrawal requests and the transfer of them (F-352, F-408). */
final class Payouts
{
    private const STATUS_NAMES = [
        'paid' => ['fa' => 'واریز شد', 'en' => 'paid'],
        'rejected' => ['fa' => 'رد شد', 'en' => 'rejected'],
    ];

    public function __construct(private readonly BankAccounts $banks, private readonly Earnings $earnings) {}

    /** Why no new request can be made now; null when it can. */
    public function blocked(int $designer, array $balances, ?array $bank, bool $lock = false): ?string
    {
        $minimum = MarketplaceSettings::read()['values']['minimum_payout'];

        return match (true) {
            DB::table('designer_payouts')->where('open_designer_id', $designer)->when($lock, fn ($q) => $q->lockForUpdate())->exists() => 'open',
            $this->banks->pending($designer, $lock) !== null => 'bank_change',
            !$bank => 'no_bank',
            $minimum === null || $minimum === '' => 'no_minimum',
            $balances['available'] < max(1, (int) $minimum) => 'below_minimum',
            default => null,
        };
    }

    /** Always the whole free balance; $seen is the amount the designer confirmed. */
    public function request(User $designer, int $seen): int
    {
        $this->earnings->sweep($designer->id);

        return Ledger::locked($designer->id, function () use ($designer, $seen) {
            $open = DB::table('designer_payouts')->where('open_designer_id', $designer->id)->lockForUpdate()->first();
            // Pressing the button twice makes one request.
            if ($open && $open->status === 'pending' && (int) $open->amount_toman === $seen) return (int) $open->id;
            $balances = Ledger::balances($designer->id, true);
            $bank = $this->banks->current($designer->id);
            if ($reason = $this->blocked($designer->id, $balances, $bank, true)) throw new CodedError($reason, 409);
            $amount = $balances['available'];
            if ($amount !== $seen) throw new CodedError('amount_changed');
            $id = DB::table('designer_payouts')->insertGetId([
                'designer_id' => $designer->id, 'open_designer_id' => $designer->id, 'amount_toman' => $amount, 'status' => 'pending',
                'bank' => Crypt::encryptString(json_encode($bank, JSON_THROW_ON_ERROR)), 'created_at' => now(),
            ]);
            Ledger::post($designer->id, 'payout_request', ['available' => -$amount, 'settling' => $amount],
                ['payout_id' => $id, 'entry_key' => "payout:$id"]);
            DB::table('designer_earnings')->where('designer_id', $designer->id)->whereNotNull('released_at')->whereNull('reversed_at')
                ->whereNull('payout_id')->whereColumn('debt_toman', '<', 'share_toman')->update(['payout_id' => $id]);
            DB::afterCommit(fn () => rescue(fn () => NoticePublisher::admins('admin_payout')));

            return $id;
        });
    }

    public function cancel(User $designer, int $id): void
    {
        Ledger::locked($designer->id, function () use ($designer, $id) {
            $payout = DB::table('designer_payouts')->where('designer_id', $designer->id)->where('id', $id)->lockForUpdate()->first();
            if (!$payout) throw new CodedError('missing', 404);
            if ($payout->status === 'cancelled') return;
            if ($payout->status !== 'pending') throw new CodedError('not_cancellable', 409);
            self::close($payout, 'cancelled');
        });
    }

    public function start(User $actor, int $id): void
    {
        $this->decide($id, ['pending'], function (object $payout) use ($actor) {
            DB::table('designer_payouts')->where('id', $payout->id)->update(['status' => 'transferring', 'started_at' => now(), 'actor_id' => $actor->id]);
            LogService::audit($actor, 'settlements', 'payout.start', ['amount' => $payout->amount_toman], 'designer_payout', $payout->id);
        });
    }

    public function paid(User $actor, int $id, string $date, string $tracking): void
    {
        $this->decide($id, ['transferring'], function (object $payout) use ($actor, $date, $tracking) {
            $amount = (int) $payout->amount_toman;
            Ledger::post((int) $payout->designer_id, 'payout_paid', ['settling' => -$amount, 'paid' => $amount],
                ['payout_id' => $payout->id, 'entry_key' => "paid:$payout->id", 'actor_id' => $actor->id]);
            DB::table('designer_payouts')->where('id', $payout->id)->update(['status' => 'paid', 'open_designer_id' => null,
                'transfer_date' => $date, 'tracking_code' => $tracking, 'closed_at' => now(), 'actor_id' => $actor->id]);
            LogService::audit($actor, 'settlements', 'payout.paid', ['amount' => $amount], 'designer_payout', $payout->id);
            self::tell($payout, 'paid');
        });
    }

    public function reject(User $actor, int $id, string $reason): void
    {
        $this->decide($id, ['pending', 'transferring'], function (object $payout) use ($actor, $reason) {
            self::close($payout, 'rejected', $reason, $actor->id);
            LogService::audit($actor, 'settlements', 'payout.reject', ['amount' => $payout->amount_toman], 'designer_payout', $payout->id);
            self::tell($payout, 'rejected');
        });
    }

    /** Gives the money of an open request back to the free balance; the caller holds the account lock. */
    public static function close(object $payout, string $status, ?string $reason = null, ?int $actor = null): void
    {
        $designer = (int) $payout->designer_id;
        $amount = (int) $payout->amount_toman;
        Ledger::post($designer, 'payout_return', ['available' => $amount, 'settling' => -$amount],
            ['payout_id' => $payout->id, 'entry_key' => "return:$payout->id", 'reason' => $reason, 'actor_id' => $actor]);
        DB::table('designer_payouts')->where('id', $payout->id)->update(['status' => $status, 'open_designer_id' => null,
            'reason' => $reason, 'closed_at' => now(), 'actor_id' => $actor]);
        DB::table('designer_earnings')->where('payout_id', $payout->id)->update(['payout_id' => null]);
        Ledger::recover($designer);
    }

    private function decide(int $id, array $from, \Closure $change): void
    {
        $designer = DB::table('designer_payouts')->where('id', $id)->value('designer_id');
        if (!$designer) throw new CodedError('missing', 404);
        Ledger::locked((int) $designer, function () use ($id, $from, $change) {
            $payout = DB::table('designer_payouts')->where('id', $id)->lockForUpdate()->first();
            if (!in_array($payout->status, $from, true)) throw new CodedError('payout_changed', 409);
            $change($payout);
        });
    }

    private static function tell(object $payout, string $status): void
    {
        DB::afterCommit(fn () => rescue(fn () => NoticePublisher::publish(User::findOrFail($payout->designer_id), 'settlement',
            ['amount' => number_format($payout->amount_toman), 'status' => self::STATUS_NAMES[$status]])));
    }
}
