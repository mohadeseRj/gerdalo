<?php

namespace Modules\Catalog\Services\Orders;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\RawCatalogInventory;

/** The stock a manual order keeps from the moment its link is made until it is paid or runs out (F-380). */
final class OrderHold
{
    public function __construct(private readonly RawCatalogInventory $inventory) {}

    /** Runs inside the transaction that writes the order. */
    public function take(int $order): void
    {
        try {
            foreach ($this->goods($order) as $variant => $quantity) $this->inventory->changeReservation($variant, $quantity);
        } catch (ValidationException) {
            throw new CartError('stock');
        }
        DB::table('orders')->where('id', $order)->update(['stock_held' => true]);
    }

    /** Gives the goods back once; safe to call for any order. */
    public function release(int $order): void
    {
        DB::transaction(function () use ($order) {
            $held = DB::table('orders')->where('id', $order)->lockForUpdate()->value('stock_held');
            if (!$held) return;
            foreach ($this->goods($order) as $variant => $quantity) $this->inventory->changeReservation($variant, -$quantity);
            DB::table('orders')->where('id', $order)->update(['stock_held' => false]);
        }, 3);
    }

    /** An ended link frees its goods even while the gateway has not answered yet. */
    public function sweep(): void
    {
        $ended = DB::table('orders')->where('stock_held', true)->where('reserved_until', '<=', now())->pluck('id');
        foreach ($ended as $order) rescue(fn () => $this->release($order));
    }

    /** @return array<int, int> quantity by stock variant, always locked in the same order */
    private function goods(int $order): array
    {
        return DB::table('order_lines')->where('order_id', $order)->groupBy('source_variant_id')->orderBy('source_variant_id')
            ->selectRaw('source_variant_id, sum(quantity) as total')->pluck('total', 'source_variant_id')
            ->map(fn ($total) => (int) $total)->all();
    }
}
