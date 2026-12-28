<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\PriceTables;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\StorefrontListing;
use Symfony\Component\HttpFoundation\Response;

/** Favorites of the three card types: ready products, raw models and designs. */
final class MarketplaceFavoriteController extends Controller
{
    private const TYPES = ['ready', 'raw', 'design'];
    private const PER_PAGE = 24;

    public function __construct(private readonly PriceTables $prices) {}

    public function ids(Request $request): JsonResponse
    {
        $items = $this->items($request->user()->id);
        $ids = collect(self::TYPES)->mapWithKeys(fn ($type) => [
            $type => $items->where('type', $type)->pluck('id')->values(),
        ]);

        return $this->panelData($ids)->header('Cache-Control', 'private, no-store');
    }

    public function index(Request $request): JsonResponse
    {
        $input = $request->validate([
            'type' => ['sometimes', 'in:all,ready,raw,design'], 'page' => ['sometimes', 'integer', 'min:1', 'max:1000000'],
        ]);
        $locale = ContentLocale::fromRequest($request);
        $type = $input['type'] ?? 'all';
        $items = $this->items($request->user()->id)->when($type !== 'all', fn ($list) => $list->where('type', $type))->values();
        $last = max(1, (int) ceil($items->count() / self::PER_PAGE));
        $page = min($last, (int) ($input['page'] ?? 1));
        $shown = $items->forPage($page, self::PER_PAGE)->values();

        $cards = [];
        foreach ($shown->pluck('type')->unique() as $kind) {
            $list = app(StorefrontListing::class)->cards($locale, $kind, $this->prices)
                ->only($shown->where('type', $kind)->pluck('id')->all());
            if ($kind === 'ready') $list = ProductOffer::presentCards($list->values(), $locale)->keyBy('id');
            $cards[$kind] = $list;
        }

        return response()->json([
            'data' => $shown->map(function ($item) use ($cards, $locale) {
                $card = $cards[$item['type']]->get($item['id']);
                if ($card) {
                    $card->kind = $item['type'];
                    unset($card->description);
                }

                return ['type' => $item['type'], 'id' => $item['id'], 'product' => $card,
                    'name' => $card?->name ?? $this->name($item['type'], $item['id'], $locale->locale)];
            }),
            'current_page' => $page, 'last_page' => $last, 'total' => $items->count(),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request, string $type, int $id): Response
    {
        $locale = ContentLocale::fromRequest($request);
        $visible = $type === 'ready'
            ? ProductOffer::visibleIn($locale)->where('products.id', $id)->exists()
            : app(StorefrontListing::class)->cards($locale, $type, $this->prices)->has($id);
        abort_unless($visible, 404);

        $row = ['user_id' => $request->user()->id, 'created_at' => now()];
        if ($type === 'ready') {
            DB::table('product_favorites')->insertOrIgnore($row + ['product_id' => $id]);
        } else {
            DB::table('catalog_favorites')->insertOrIgnore($row + ['type' => $type, 'item_id' => $id]);
        }

        return response()->noContent();
    }

    public function destroy(Request $request, string $type, int $id): Response
    {
        $query = $type === 'ready'
            ? DB::table('product_favorites')->where('product_id', $id)
            : DB::table('catalog_favorites')->where(['type' => $type, 'item_id' => $id]);
        $query->where('user_id', $request->user()->id)->delete();

        return response()->noContent();
    }

    private function items(int $userId): Collection
    {
        $ready = DB::table('product_favorites')->where('user_id', $userId)->get(['product_id as id', 'created_at'])
            ->map(fn ($row) => ['type' => 'ready', 'id' => (int) $row->id, 'at' => (string) $row->created_at]);
        $other = DB::table('catalog_favorites')->where('user_id', $userId)->get(['type', 'item_id as id', 'created_at'])
            ->map(fn ($row) => ['type' => $row->type, 'id' => (int) $row->id, 'at' => (string) $row->created_at]);

        return $ready->concat($other)->sortBy([['at', 'desc'], ['id', 'desc']])->values();
    }

    // The name stays on the card of an item that is no longer public.
    private function name(string $type, int $id, string $locale): string
    {
        $name = match ($type) {
            'ready' => DB::table('content_translations')->where('product_id', $id)->where('locale', $locale)->value('name'),
            'raw' => DB::table('catalog_raw_model_translations')->where('product_model_id', $id)->where('locale', $locale)->value('name'),
            default => DB::table('studio_works')->where('id', $id)->value('name'),
        };

        return (string) $name;
    }
}
