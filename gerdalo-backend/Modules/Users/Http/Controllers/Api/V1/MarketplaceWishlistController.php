<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\ProductOffer;
use Symfony\Component\HttpFoundation\Response;

final class MarketplaceWishlistController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']]);
        $locale = ContentLocale::fromRequest($request);
        $page = ProductOffer::query($locale)
            ->join('product_favorites as favorites', 'favorites.product_id', '=', 'products.id')
            ->where('favorites.user_id', $request->user()->id)
            ->orderByDesc('favorites.created_at')->orderByDesc('products.id')
            ->paginate(24)->appends(['locale' => $locale->locale]);
        $page->setCollection(ProductOffer::presentCards($page->getCollection(), $locale));

        return $this->panelPage($page)->header('Cache-Control', 'private, no-store');
    }

    public function ids(Request $request): JsonResponse
    {
        $ids = DB::table('product_favorites')->where('user_id', $request->user()->id)
            ->pluck('product_id')->map(fn ($id) => (int) $id);

        return $this->panelData($ids)->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request, int $product): Response
    {
        $locale = ContentLocale::fromRequest($request);
        DB::transaction(function () use ($request, $product, $locale) {
            $publicProduct = ProductOffer::visibleIn($locale)->where('products.id', $product)
                ->lockForUpdate()->first(['products.id']);
            abort_unless($publicProduct, 404);
            DB::table('product_favorites')->upsert([
                'user_id' => $request->user()->id,
                'product_id' => $product,
                'created_at' => now(),
            ], ['user_id', 'product_id'], ['product_id']);
        }, 3);

        return response()->noContent();
    }

    public function destroy(Request $request, int $product): Response
    {
        DB::table('product_favorites')->where('user_id', $request->user()->id)
            ->where('product_id', $product)->delete();

        return response()->noContent();
    }
}
