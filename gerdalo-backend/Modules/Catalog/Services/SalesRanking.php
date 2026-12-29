<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Modules\Users\Services\DesignerDirectory;

/**
 * What sold in the last 90 days: paid orders that were not cancelled (F-097, F-117, F-153).
 * Rebuilt once a day; every list reads the stored numbers.
 */
final class SalesRanking
{
    public const DAYS = 90;

    /** A bestseller row with fewer sold items than this is hidden. */
    public const MINIMUM_ITEMS = 3;

    /** Two products are "bought together" from this many separate orders. */
    public const MINIMUM_ORDERS = 3;

    private const CANCELLED = ['cancelled', 'refund_due', 'refunded'];

    /** @return array<int, int> item id to units; ready: product, raw: raw model, design: studio work */
    public static function units(string $type): array
    {
        return DB::table('catalog_sales')->where('type', $type)->pluck('units', 'item_id')
            ->map(fn ($units) => (int) $units)->all();
    }

    public function refresh(): void
    {
        $lines = DB::table('order_lines as l')->join('orders as o', 'o.id', 'l.order_id')
            ->join('catalog_variants as source', 'source.id', 'l.source_variant_id')
            ->where('o.paid_at', '>=', now()->subDays(self::DAYS))->whereNotIn('o.status', self::CANCELLED)
            ->orderBy('l.id')
            ->get(['l.order_id', 'l.product_id', 'l.quantity', 'l.design', 'source.product_model_id as model']);
        $works = $this->works();
        $designs = $this->designWorks();

        $units = ['ready' => [], 'raw' => [], 'design' => [], 'designer' => []];
        // Whose work a unit is: the designer of the ready product or of any design printed on it (F-433).
        $makers = DB::table('products')->whereNotNull('designer_id')->whereIn('id', $lines->pluck('product_id')->filter()->unique())
            ->pluck('designer_id', 'id')->all();
        $authors = DB::table('studio_works')->pluck('designer_id', 'id')->all();
        $orders = [];
        foreach ($lines as $line) {
            $quantity = (int) $line->quantity;
            $units['raw'][$line->model] = ($units['raw'][$line->model] ?? 0) + $quantity;
            $sold = [];
            if ($line->product_id) {
                $units['ready'][$line->product_id] = ($units['ready'][$line->product_id] ?? 0) + $quantity;
                $orders[$line->order_id][$line->product_id] = true;
                if (isset($works[$line->product_id])) $sold[$works[$line->product_id]] = true;
            }
            foreach (collect(json_decode($line->design ?? 'null', true)['pages'] ?? [])->flatten(1)->pluck('design')->filter() as $version) {
                if (isset($designs[$version])) $sold[$designs[$version]] = true;
            }
            // A design placed twice on one item is still one unit of that design.
            foreach (array_keys($sold) as $work) $units['design'][$work] = ($units['design'][$work] ?? 0) + $quantity;
            $designers = [];
            if (isset($makers[$line->product_id])) $designers[$makers[$line->product_id]] = true;
            foreach (array_keys($sold) as $work) $designers[$authors[$work]] = true;
            foreach (array_keys($designers) as $designer) {
                $units['designer'][$designer] = ($units['designer'][$designer] ?? 0) + $quantity;
            }
        }

        $pairs = [];
        foreach ($orders as $products) {
            foreach (array_keys($products) as $product) {
                foreach (array_keys($products) as $related) {
                    if ($product !== $related) $pairs[$product][$related] = ($pairs[$product][$related] ?? 0) + 1;
                }
            }
        }

        $rows = [];
        foreach ($units as $type => $items) {
            foreach ($items as $id => $sum) $rows[] = ['type' => $type, 'item_id' => $id, 'units' => $sum];
        }
        $together = [];
        foreach ($pairs as $product => $related) {
            foreach ($related as $id => $count) {
                if ($count >= self::MINIMUM_ORDERS) $together[] = ['product_id' => $product, 'related_product_id' => $id, 'orders' => $count];
            }
        }

        DB::transaction(function () use ($rows, $together) {
            DB::table('catalog_sales')->delete();
            DB::table('catalog_co_purchases')->delete();
            foreach (array_chunk($rows, 500) as $chunk) DB::table('catalog_sales')->insert($chunk);
            foreach (array_chunk($together, 500) as $chunk) DB::table('catalog_co_purchases')->insert($chunk);
        }, 3);
        DesignerDirectory::invalidate();
    }

    /** @return array<int, int> studio product to its work */
    private function works(): array
    {
        return DB::table('studio_work_products')->whereNotNull('product_id')->pluck('studio_work_id', 'product_id')->all();
    }

    /** @return array<int, int> any version of a gallery design to its work, so earlier versions keep their sales */
    private function designWorks(): array
    {
        return DB::table('studio_work_products as swp')->join('products', 'products.id', 'swp.product_id')
            ->join('design_versions as current', 'current.id', 'products.design_version_id')
            ->join('design_versions as any_version', 'any_version.design_id', 'current.design_id')
            ->pluck('swp.studio_work_id', 'any_version.id')->all();
    }
}
