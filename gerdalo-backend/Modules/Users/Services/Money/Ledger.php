<?php

namespace Modules\Users\Services\Money;

use Illuminate\Support\Facades\DB;

/**
 * The append-only money book of designers. Every change takes the designer's account lock first, and
 * balances are read with a locking read, so a second request never decides on an older snapshot.
 */
final class Ledger
{
    public const COLUMNS = ['pending', 'available', 'settling', 'paid', 'debt', 'owed'];

    /** Runs $change while nobody else moves this designer's money. */
    public static function locked(int $designer, \Closure $change): mixed
    {
        return DB::transaction(function () use ($designer, $change) {
            self::lock($designer);

            return $change();
        }, 5);
    }

    public static function lock(int $designer): void
    {
        DB::table('designer_accounts')->insertOrIgnore(['designer_id' => $designer, 'created_at' => now()]);
        DB::table('designer_accounts')->where('designer_id', $designer)->lockForUpdate()->first();
    }

    /** @return array{pending: int, available: int, settling: int, paid: int, debt: int, owed: int} */
    public static function balances(int $designer, bool $lock = false): array
    {
        $row = DB::table('designer_ledger')->where('designer_id', $designer)->when($lock, fn ($q) => $q->lockForUpdate())
            ->selectRaw(implode(', ', array_map(fn ($c) => "COALESCE(SUM($c), 0) AS $c", self::COLUMNS)))->first();
        $balances = array_map('intval', array_intersect_key((array) $row, array_flip(self::COLUMNS)));
        // The registration debt starts on the debt row; the book only holds what moved it since.
        $debt = DB::table('seller_registration_debts')->where('user_id', $designer)->when($lock, fn ($q) => $q->lockForUpdate())->first();
        $balances['debt'] = (int) ($debt->remaining_toman ?? 0);

        return $balances;
    }

    /**
     * One row of the book. $moves holds signed amounts by column; a debt move also updates the debt row.
     * A repeated $key fails instead of counting money twice.
     */
    public static function post(int $designer, string $type, array $moves, array $columns = []): void
    {
        DB::table('designer_ledger')->insert(['designer_id' => $designer, 'type' => $type, 'created_at' => now()] + $columns + $moves);
        if (!empty($moves['debt'])) {
            $moves['debt'] > 0
                ? DB::table('seller_registration_debts')->where('user_id', $designer)->increment('remaining_toman', $moves['debt'])
                : DB::table('seller_registration_debts')->where('user_id', $designer)->decrement('remaining_toman', -$moves['debt']);
        }
    }

    /** Money already paid for a returned sale is taken back from whatever is free now (F-350). */
    public static function recover(int $designer): void
    {
        $balances = self::balances($designer, true);
        $amount = min($balances['owed'], $balances['available']);
        if ($amount > 0) self::post($designer, 'recover', ['available' => -$amount, 'owed' => -$amount]);
    }
}
