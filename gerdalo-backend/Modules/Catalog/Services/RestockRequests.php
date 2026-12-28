<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;

/** "خبرم کن": one open request per user and combination, closed by the first notice. */
final class RestockRequests
{
    /**
     * Notifies the waiting buyers of every combination that can be ordered again.
     * With ids, only those variants and the ready variants fed by them; without, everything (scheduled sweep).
     */
    public static function dispatch(?array $variantIds = null): void
    {
        $query = DB::table('catalog_restock_requests as r')->join('catalog_variants as v', 'v.id', 'r.variant_id');
        if ($variantIds !== null) {
            $query->where(fn ($q) => $q->whereIn('v.id', $variantIds)->orWhereIn('v.source_variant_id', $variantIds));
        }
        foreach ($query->get(['r.user_id', 'r.variant_id']) as $pending) {
            DB::transaction(fn () => self::send((int) $pending->user_id, (int) $pending->variant_id));
        }
    }

    public static function available(int $variantId, ?int $productId): bool
    {
        if ($productId) {
            return DB::table('products')->join('catalog_variants as v', 'v.product_model_id', 'products.product_model_id')
                ->where('products.id', $productId)->where('v.id', $variantId)
                ->whereRaw(ProductOffer::purchasableSql('v'))->exists();
        }

        return DB::table('catalog_variants as v')->join('product_models as m', 'm.id', 'v.product_model_id')
            ->join('catalog_categories as c', 'c.id', 'm.category_id')
            ->where('v.id', $variantId)->where('m.raw_status', 'published')->where('c.is_active', true)
            ->where('v.is_active', true)->where('v.selection_enabled', true)->whereColumn('v.stock', '>', 'v.reserved_stock')
            ->exists();
    }

    private static function send(int $userId, int $variantId): void
    {
        $request = DB::table('catalog_restock_requests')->where(['user_id' => $userId, 'variant_id' => $variantId])
            ->lockForUpdate()->first();
        $productId = $request?->product_id ? (int) $request->product_id : null;
        if (!$request || !self::available($variantId, $productId)) return;
        $user = User::marketplace()->where('is_active', true)->find($userId);
        if (!$user) return;

        NoticePublisher::publish($user, 'restock', self::values($variantId, $productId));
        DB::table('catalog_restock_requests')->where(['user_id' => $userId, 'variant_id' => $variantId])->delete();
    }

    private static function values(int $variantId, ?int $productId): array
    {
        $variant = DB::table('catalog_variants')->where('id', $variantId)->first();
        $texts = DB::table('content_translations')->where('variant_id', $variantId)->get(['locale', 'color', 'size'])->keyBy('locale');
        $pair = fn (string $field) => [
            'fa' => (string) ($texts->get('fa')?->$field ?? $variant->$field),
            'en' => (string) ($texts->get('en')?->$field ?? $variant->$field),
        ];
        $values = [
            'color' => $pair('color'), 'size' => $pair('size'),
            'color_key' => (string) ($variant->color_key ?? ProductPage::colorKey($variant->color)),
            'size_key' => ProductPage::sizeKey($variant->size) ?? '',
        ];

        if ($productId) {
            $rows = DB::table('content_translations')->where('product_id', $productId)->where('status', 'published')
                ->get(['locale', 'name', 'slug'])->keyBy('locale');
            $first = $rows->get('fa') ?? $rows->first();

            return $values + [
                'product' => ['fa' => (string) $first?->name, 'en' => (string) ($rows->get('en')?->name ?? $first?->name)],
                'slug' => ['fa' => (string) $first?->slug, 'en' => (string) ($rows->get('en')?->slug ?? $first?->slug)],
            ];
        }

        $model = DB::table('product_models')->where('id', $variant->product_model_id)->first(['name', 'slug']);
        $names = DB::table('catalog_raw_model_translations')->where('product_model_id', $variant->product_model_id)->pluck('name', 'locale');

        return $values + [
            'product' => ['fa' => (string) ($names['fa'] ?? $model->name), 'en' => (string) ($names['en'] ?? $model->name)],
            'slug' => $model->slug, 'raw' => true, 'variant' => $variantId,
        ];
    }
}
