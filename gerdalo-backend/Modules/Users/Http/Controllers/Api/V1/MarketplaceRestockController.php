<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\RestockRequests;
use Symfony\Component\HttpFoundation\Response;

final class MarketplaceRestockController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $rows = DB::table('catalog_restock_requests as r')->join('catalog_variants as v', 'v.id', 'r.variant_id')
            ->join('product_models as m', 'm.id', 'v.product_model_id')
            ->where('r.user_id', $request->user()->id)->orderByDesc('r.created_at')->orderByDesc('r.variant_id')
            ->get(['r.variant_id', 'r.product_id', 'm.id as model_id', 'm.name', 'm.slug', 'v.color', 'v.size', 'v.model', 'v.color_key']);

        return $this->panelData($rows->map(function ($row) use ($locale) {
            $text = DB::table('content_translations')->where('variant_id', $row->variant_id)
                ->where('locale', $locale->locale)->first(['color', 'size', 'model']);
            $product = $row->product_id
                ? ProductOffer::visibleIn($locale)->where('products.id', $row->product_id)->first(['pt.name', 'pt.slug']) : null;
            $rawName = $row->product_id ? null : DB::table('catalog_raw_model_translations')
                ->where('product_model_id', $row->model_id)->where('locale', $locale->locale)->value('name');

            return [
                'variant_id' => (int) $row->variant_id, 'product_id' => $row->product_id ? (int) $row->product_id : null,
                'name' => $product?->name ?? $rawName ?? $row->name,
                'color' => $text?->color ?? $row->color, 'size' => $text?->size ?? $row->size, 'model' => $text?->model ?? $row->model,
                'path' => $product ? '/products/'.rawurlencode($product->slug).'?variant='.$row->variant_id
                    : ($row->product_id ? null : '/raw-products/'.rawurlencode($row->slug).'?variant='.$row->variant_id),
            ];
        }))->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request, int $variant): Response
    {
        $productId = $request->validate(['product_id' => ['nullable', 'integer', 'min:1']])['product_id'] ?? null;
        $locale = ContentLocale::fromRequest($request);
        DB::transaction(function () use ($request, $variant, $productId, $locale) {
            $query = DB::table('catalog_variants as v')->where('v.id', $variant)->where('v.selection_enabled', true);
            if ($productId) {
                $query->whereIn('v.product_model_id', ProductOffer::visibleIn($locale)->where('products.id', $productId)
                    ->select('products.product_model_id'));
            } else {
                $query->join('product_models as m', 'm.id', 'v.product_model_id')->where('m.raw_status', 'published')
                    ->where('v.is_active', true);
            }
            abort_unless($query->lockForUpdate()->first(['v.id']), 404);
            abort_if(RestockRequests::available($variant, $productId), 409);
            DB::table('catalog_restock_requests')->upsert(
                ['variant_id' => $variant, 'user_id' => $request->user()->id, 'product_id' => $productId, 'created_at' => now()],
                ['user_id', 'variant_id'], ['product_id'],
            );
        });

        return response()->noContent();
    }

    public function destroy(Request $request, int $variant): Response
    {
        DB::table('catalog_restock_requests')->where(['user_id' => $request->user()->id, 'variant_id' => $variant])->delete();

        return response()->noContent();
    }
}
