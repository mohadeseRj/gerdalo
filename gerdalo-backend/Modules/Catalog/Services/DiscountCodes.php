<?php

namespace Modules\Catalog\Services;

use App\Support\InputText;
use Brick\Math\BigRational as Amount;
use Brick\Math\RoundingMode;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * One discount code per order (F-256 to F-259, F-403). It is taken off after product discounts and only
 * from the chosen price parts; shipping and the designer's net share stay as they are (D-02).
 */
final class DiscountCodes
{
    /** Raw goods, printing and artwork; packs and urgency are never discounted. */
    public const PARTS = ['raw', 'print', 'design'];

    public static function normalize(string $code): string
    {
        return mb_strtoupper(preg_replace('/\s+/u', '', InputText::normalize($code)));
    }

    public function find(string $code): ?object
    {
        return DB::table('discount_codes')->where('code', self::normalize($code))->first();
    }

    /**
     * The toman this code takes off these goods.
     *
     * @param list<array{category: ?int, raw: string, print: string, design: string, total: int}> $basis
     * @param array{int, int} $own places and toman this buyer's own unpaid order already holds
     * @throws CartError code_invalid, code_time, code_capacity or code_goods
     */
    public function amount(?object $code, array $basis, array $own = [0, 0]): int
    {
        if (!$code || !$code->is_active) throw new CartError('code_invalid', 422);
        if (now()->lt(Carbon::parse($code->starts_at)) || now()->gte(Carbon::parse($code->ends_at))) {
            throw new CartError('code_time', 422);
        }
        // Places held by orders still being paid count too, so the last one cannot be taken twice.
        $count = (int) $code->taken_count - $own[0];
        $spent = (int) $code->taken_amount - $own[1];
        if (($code->max_uses !== null && $count >= $code->max_uses) || ($code->max_amount !== null && $spent >= $code->max_amount)) {
            throw new CartError('code_capacity', 422);
        }

        $allowed = $code->categories === null ? null : $this->withChildren(json_decode($code->categories, true));
        $parts = json_decode($code->parts, true);
        $eligible = Amount::of(0);
        $goods = 0;
        foreach ($basis as $line) {
            $goods += $line['total'];
            if ($allowed !== null && !isset($allowed[$line['category']])) continue;
            foreach ($parts as $part) $eligible = $eligible->plus(Amount::of($line[$part]));
        }
        $eligible = $eligible->toScale(0, RoundingMode::HalfUp)->toInt();
        $discount = $code->type === 'percent'
            ? Amount::of($eligible)->multipliedBy($code->value)->dividedBy(100)->toScale(0, RoundingMode::HalfUp)->toInt()
            : min((int) $code->value, $eligible);
        $discount = min($discount, $goods);
        if ($discount < 1) throw new CartError('code_goods', 422);
        // The amount limit is never passed: a discount larger than what is left is refused.
        if ($code->max_amount !== null && $spent + $discount > $code->max_amount) throw new CartError('code_capacity', 422);

        return $discount;
    }

    /** Takes one place for a new order; the code is checked again under a lock. */
    public function hold(int $order, int $code, array $basis): int
    {
        return DB::transaction(function () use ($order, $code, $basis) {
            $row = DB::table('discount_codes')->where('id', $code)->lockForUpdate()->first();
            $amount = $this->amount($row, $basis);
            DB::table('discount_code_uses')->insert([
                'code_id' => $code, 'order_id' => $order, 'amount_toman' => $amount, 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('discount_codes')->where('id', $code)->incrementEach(['taken_count' => 1, 'taken_amount' => $amount]);

            return $amount;
        }, 3);
    }

    /**
     * Takes back the place of an order that was cancelled and then turned out to be paid. The buyer
     * already paid the discounted amount, so the use is recorded even past the code's limits (F-269).
     */
    public function retake(int $order, int $code, int $amount): void
    {
        DB::transaction(function () use ($order, $code, $amount) {
            DB::table('discount_codes')->where('id', $code)->lockForUpdate()->first();
            if (DB::table('discount_code_uses')->where('order_id', $order)->exists()) return;
            DB::table('discount_code_uses')->insert([
                'code_id' => $code, 'order_id' => $order, 'amount_toman' => $amount, 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('discount_codes')->where('id', $code)->incrementEach(['taken_count' => 1, 'taken_amount' => $amount]);
        });
    }

    /** The payment succeeded: the held place is used. */
    public function consume(int $order): void
    {
        DB::table('discount_code_uses')->where('order_id', $order)->whereNull('consumed_at')
            ->update(['consumed_at' => now(), 'updated_at' => now()]);
    }

    /** A paid order that is cancelled gives its use back to the code, once. The money plays no part. */
    public function free(int $order): void
    {
        DB::transaction(function () use ($order) {
            $use = DB::table('discount_code_uses')->where('order_id', $order)->whereNull('freed_at')->first();
            if (!$use) return;
            DB::table('discount_codes')->where('id', $use->code_id)->lockForUpdate()->first();
            // Only the call that marks the row gives the place back.
            if (DB::table('discount_code_uses')->where('id', $use->id)->whereNull('freed_at')->update(['freed_at' => now(), 'updated_at' => now()])) {
                DB::table('discount_codes')->where('id', $use->code_id)
                    ->decrementEach(['taken_count' => 1, 'taken_amount' => (int) $use->amount_toman]);
            }
        }, 3);
    }

    /** An order that ends without being paid gives its held place back. */
    public function release(int $order): void
    {
        DB::transaction(function () use ($order) {
            $use = DB::table('discount_code_uses')->where('order_id', $order)->whereNull('consumed_at')->first();
            if (!$use) return;
            // The code first, as in hold(); only the call that removes the place gives it back.
            DB::table('discount_codes')->where('id', $use->code_id)->lockForUpdate()->first();
            if (DB::table('discount_code_uses')->where('id', $use->id)->whereNull('consumed_at')->delete()) {
                DB::table('discount_codes')->where('id', $use->code_id)
                    ->decrementEach(['taken_count' => 1, 'taken_amount' => (int) $use->amount_toman]);
            }
        }, 3);
    }

    /** @return array<int, true> the chosen categories and everything below them */
    private function withChildren(array $ids): array
    {
        $all = array_fill_keys($ids, true);
        $rows = DB::table('catalog_categories')->whereNotNull('parent_id')->pluck('parent_id', 'id');
        do {
            $found = false;
            foreach ($rows as $id => $parent) {
                if (isset($all[$parent]) && !isset($all[$id])) $found = $all[$id] = true;
            }
        } while ($found);

        return $all;
    }
}
