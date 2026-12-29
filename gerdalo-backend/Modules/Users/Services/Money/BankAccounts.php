<?php

namespace Modules\Users\Services\Money;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use App\Exceptions\CodedError;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;
use Modules\Users\Services\SellerRequests;
use Modules\Users\Support\MarketplaceIdentity;

/** The account a designer is paid to, and changing it with a code and the team's approval (F-352, F-408). */
final class BankAccounts
{
    /** @return array{iban: string, card: string, holder: string}|null the approved account */
    public function current(int $designer): ?array
    {
        $own = DB::table('designer_bank_accounts')->where('designer_id', $designer)->first();
        if ($own) return $this->open($own->payload);
        $request = DB::table('seller_requests')->where('user_id', $designer)->whereNotNull('submitted_at')->first();
        $data = SellerRequests::data($request);

        return empty($data['iban']) ? null : ['iban' => $data['iban'], 'card' => $data['card'] ?? '', 'holder' => $data['holder'] ?? ''];
    }

    public function pending(int $designer, bool $lock = false): ?object
    {
        return DB::table('designer_bank_changes')->where('open_designer_id', $designer)->when($lock, fn ($q) => $q->lockForUpdate())->first();
    }

    /** Only a part of the numbers is ever sent back (F-362). */
    public static function masked(?array $bank): ?array
    {
        return $bank ? ['iban' => substr($bank['iban'], -4), 'card' => substr($bank['card'], -4), 'holder' => $bank['holder']] : null;
    }

    public function open(string $payload): array
    {
        return json_decode(Crypt::decryptString($payload), true, flags: JSON_THROW_ON_ERROR);
    }

    /** @param array{iban: string, card: string, holder: string} $bank already checked for format */
    public function ask(User $designer, array $bank): void
    {
        $key = MarketplaceIdentity::fingerprint($bank['iban']);
        Ledger::locked($designer->id, function () use ($designer, $bank, $key) {
            if ($this->pending($designer->id, true)) throw new CodedError('bank_change', 409);
            if ($this->taken($designer->id, $key)) throw ValidationException::withMessages(['iban' => 'iban_duplicate']);
            $current = $this->current($designer->id);
            if ($current === $bank) throw ValidationException::withMessages(['iban' => 'iban_same']);
            DB::table('designer_bank_changes')->insert([
                'designer_id' => $designer->id, 'open_designer_id' => $designer->id,
                'payload' => Crypt::encryptString(json_encode($bank, JSON_THROW_ON_ERROR)),
                'previous' => $current ? Crypt::encryptString(json_encode($current, JSON_THROW_ON_ERROR)) : null,
                'iban_key' => $key, 'status' => 'pending', 'created_at' => now(),
            ]);
            // A request not yet being transferred would go to the old account.
            $open = DB::table('designer_payouts')->where('open_designer_id', $designer->id)->where('status', 'pending')->lockForUpdate()->first();
            if ($open && ($current['iban'] ?? null) !== $bank['iban']) Payouts::close($open, 'cancelled', 'با درخواست تغییر شبا لغو شد.');
            DB::afterCommit(fn () => rescue(fn () => NoticePublisher::admins('admin_payout')));
        });
    }

    public function decide(User $actor, int $id, bool $approve, ?string $reason): void
    {
        $designer = DB::table('designer_bank_changes')->where('id', $id)->value('designer_id');
        if (!$designer) throw new CodedError('missing', 404);
        Ledger::locked((int) $designer, function () use ($actor, $id, $approve, $reason) {
            $change = DB::table('designer_bank_changes')->where('id', $id)->lockForUpdate()->first();
            if ($change->status !== 'pending') throw new CodedError('payout_changed', 409);
            if ($approve) {
                if ($this->taken((int) $change->designer_id, $change->iban_key)) {
                    throw ValidationException::withMessages(['iban' => 'این شبا برای حساب دیگری ثبت شده است.']);
                }
                DB::table('designer_bank_accounts')->updateOrInsert(['designer_id' => $change->designer_id],
                    ['payload' => $change->payload, 'iban_key' => $change->iban_key, 'approved_at' => now()]);
            }
            DB::table('designer_bank_changes')->where('id', $id)->update(['status' => $approve ? 'approved' : 'rejected',
                'open_designer_id' => null, 'reason' => $reason, 'actor_id' => $actor->id, 'closed_at' => now()]);
            LogService::audit($actor, 'settlements', $approve ? 'bank.approve' : 'bank.reject', [], 'user', (int) $change->designer_id);
            DB::afterCommit(fn () => rescue(fn () => NoticePublisher::publish(User::findOrFail($change->designer_id), 'bank_review', [
                'status' => $approve ? ['fa' => 'تأیید شد', 'en' => 'approved'] : ['fa' => 'رد شد', 'en' => 'rejected'],
            ])));
        });
    }

    private function taken(int $designer, string $key): bool
    {
        return DB::table('designer_bank_accounts')->where('designer_id', '!=', $designer)->where('iban_key', $key)->exists()
            || DB::table('seller_requests')->where('user_id', '!=', $designer)->where('iban_key', $key)->exists()
            || DB::table('designer_bank_changes')->where('open_designer_id', '!=', $designer)->where('iban_key', $key)->exists();
    }
}
