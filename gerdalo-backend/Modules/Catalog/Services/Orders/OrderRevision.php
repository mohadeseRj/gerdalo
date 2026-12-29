<?php

namespace Modules\Catalog\Services\Orders;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\EditorProjects;
use Modules\Catalog\Services\PrintComposer;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * "Send for review" after the team asked for a new design (F-310). The buyer's own design takes the
 * place of the ordered one; goods and amounts stay, so anything that would change the price is refused.
 */
final class OrderRevision
{
    public function __construct(private readonly OrderWorkflow $orders) {}

    public function submit(int $id, User $buyer): Order
    {
        $order = $this->orders->revised($id, $buyer, function (Order $order) use ($buyer) {
            $changed = 0;
            foreach (DB::table('order_lines')->where('order_id', $order->id)->whereNotNull('project_id')->orderBy('id')->get() as $line) {
                $project = DB::table('editor_projects')->where('id', $line->project_id)->where('user_id', $buyer->id)->lockForUpdate()->first();
                if (!$project) continue;
                $item = json_decode($project->snapshot, true, flags: JSON_THROW_ON_ERROR)['items'][0];
                $before = json_decode($line->design, true, flags: JSON_THROW_ON_ERROR);
                if (Cart::designKey($item) === Cart::designKey($before)) continue;
                $this->update($line, $project, $item, $before);
                $changed++;
            }
            if (!$changed) throw new CartError('unchanged', 422);
        });
        // The order's copy of the files is written again; the panel retries if this fails.
        rescue(fn () => app(OrderArtwork::class)->freeze($order->id));

        return $order;
    }

    private function update(object $line, object $project, array $item, array $before): void
    {
        if (empty($item['approved'])) throw new CartError('approval', 422);
        if ($item['slug'] !== $before['slug'] || (int) $item['variant'] !== (int) $line->variant_id) {
            throw new CartError('variant', 422);
        }
        $pricing = json_decode($line->pricing, true, flags: JSON_THROW_ON_ERROR);
        $pricing['row']['print'] = $this->samePrice($line, $item, $before, $pricing['row']['print'] ?? []);
        try {
            (new PrintComposer)->render($project, 0, checkStock: false);
        } catch (HttpException) {
            // Low quality, art outside the frame, or a model that is no longer offered.
            throw new CartError('design', 422);
        }
        DB::table('editor_projects')->where('id', $project->id)
            ->update(['print_revision' => $project->revision, 'design_key' => Cart::designKey($item)]);
        DB::table('order_lines')->where('id', $line->id)->update([
            'design' => json_encode($item, JSON_THROW_ON_ERROR), 'print_revision' => $project->revision,
            'pricing' => json_encode($pricing, JSON_THROW_ON_ERROR), 'print_files' => null,
        ]);
    }

    /** The print areas of the new design, when they cost what the paid ones cost. */
    private function samePrice(object $line, array $item, array $before, array $paid): array
    {
        $art = fn (array $design) => collect($design['pages'])->flatten(1)->pluck('design')->filter()->unique()->sort()->values()->all();
        // Another gallery design has its own price and pays another designer.
        if ($art($item) !== $art($before)) throw new CartError('price', 422);
        $model = DB::table('catalog_variants as v')->join('product_models as m', 'm.id', 'v.product_model_id')
            ->where('v.id', $line->source_variant_id)->value('m.raw_settings');
        $details = json_decode($model ?? 'null', true)['area_details'] ?? [];
        $areas = [];
        foreach (array_keys(array_filter($item['pages'])) as $area) {
            $areas[$area] = $paid[$area] ?? $details[$area]['fee_toman'] ?? 0;
        }
        if (array_sum($areas) !== array_sum($paid)) throw new CartError('price', 422);

        return $areas;
    }
}
