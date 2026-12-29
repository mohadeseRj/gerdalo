<?php

namespace Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Services\MarketplaceSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\CatalogCollection;
use Modules\Catalog\Services\CollectionReview;
use Modules\Catalog\Services\CollectionRules;
use Modules\Log\Services\LogService;

/** The parts of collection management beside the shared taxonomy screens (F-452, F-455). */
final class CollectionPanelController extends Controller
{
    public function settings(): JsonResponse
    {
        return $this->panelData(['limit' => CollectionRules::limit()]);
    }

    /** The active limit of every designer (F-409). */
    public function saveSettings(Request $request): JsonResponse
    {
        $limit = (int) $request->validate(['limit' => ['required', 'integer', 'between:1,1000']])['limit'];
        DB::transaction(function () use ($request, $limit) {
            $settings = MarketplaceSettings::read(true);
            $old = (int) $settings['values']['collection_limit'];
            if ($old === $limit) return;
            DB::table('marketplace_settings')->where('id', 1)->update([
                'values' => json_encode(['collection_limit' => $limit] + $settings['values'], JSON_THROW_ON_ERROR),
                'version' => $settings['version'] + 1,
            ]);
            LogService::audit($request->user(), 'settings', 'settings.updated',
                ['changes' => ['collection_limit' => ['old' => $old, 'new' => $limit]]]);
        });

        return $this->settings();
    }

    /** The order of Gerdalo's cards in the public list (F-446). */
    public function order(Request $request): JsonResponse
    {
        $ids = $request->validate(['ids' => ['required', 'array', 'list', 'max:1000'], 'ids.*' => ['required', 'integer', 'distinct']])['ids'];
        DB::transaction(function () use ($request, $ids) {
            $found = CatalogCollection::query()->whereNull('designer_id')->whereKey($ids)->lockForUpdate()->count();
            abort_unless($found === count($ids), 422);
            foreach ($ids as $position => $id) {
                // Only the place changes, so a form that is open keeps its version.
                DB::table('catalog_collections')->where('id', $id)->update(['position' => $position + 1]);
            }
            LogService::audit($request->user(), 'catalog', 'taxonomy.order', ['ids' => $ids]);
        });

        return response()->json(null, 204);
    }

    /** The designer's places taken and available. */
    public function own(Request $request): JsonResponse
    {
        return $this->panelData(['limit' => CollectionRules::limit(),
            'active' => CollectionRules::active($request->user()->id)->count()]);
    }

    public function action(Request $request, CollectionReview $review): JsonResponse
    {
        $version = (int) $request->validate(['version' => ['required', 'integer', 'min:1']])['version'];
        $id = (int) $request->route('id');
        $request->route('action') === 'submit'
            ? $review->submit($request->user(), $id, $version)
            : $review->withdraw($request->user(), $id, $version);

        return response()->json(null, 204);
    }
}
