<?php

namespace Modules\Catalog\Http\Controllers;

use App\Support\InputText;
use App\Support\RequestOnce;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\CartOwner;

/** The buyer's kept designs: what each can be ordered as today (F-316, F-318). */
final class AccountDesignsController
{
    public function index(Request $request, Cart $cart): JsonResponse
    {
        $locale = app()->getLocale() === 'en' ? 'en' : 'fa';
        $projects = DB::table('editor_projects')->where('user_id', $request->user()->id)->whereNotNull('kept_at')
            ->orderByDesc('updated_at')->limit(100)->get(['id', 'snapshot']);

        return $this->private(['data' => $projects->map(function ($project) use ($cart, $locale) {
            $item = json_decode($project->snapshot, true, flags: JSON_THROW_ON_ERROR)['items'][0];
            $offers = $cart->offers($item);
            $names = DB::table('catalog_raw_model_translations as t')->join('product_models as m', 'm.id', 't.product_model_id')
                ->where('m.slug', $item['slug'] ?? null)->pluck('t.name', 't.locale');

            return [
                'id' => $project->id,
                'product' => $names[$locale] ?? $item['name'] ?? '',
                'variant' => (int) $item['variant'],
                'variants' => array_map(fn ($choice) => ['id' => $choice['id'], 'price' => $choice['price'],
                    'color' => $choice['label'][$locale]['color'], 'size' => $choice['label'][$locale]['size']], $offers['variants']),
                'reason' => $offers['reason'],
            ];
        })->values()]);
    }

    public function order(Request $request, Cart $cart): JsonResponse
    {
        $variant = (int) $request->validate(['variant_id' => 'required|integer'])['variant_id'];
        $cart->sweep();
        try {
            return $this->private(RequestOnce::run($request, function () use ($request, $cart, $variant) {
                $cart->orderDesign(CartOwner::user($request->user()->id), (string) $request->route('project'), $variant,
                    app()->getLocale() === 'en' ? 'en' : 'fa');

                return ['added' => 1];
            }));
        } catch (CartError $error) {
            return $this->private(['code' => $error->reason] + $error->data, $error->status);
        }
    }

    /** Renaming a design that was made for the buyer changes nothing in any order. */
    public function rename(Request $request): JsonResponse
    {
        $request->merge(['name' => InputText::normalize((string) $request->input('name'))]);
        $name = $request->validate(['name' => 'required|string|max:100'])['name'];
        $job = DB::table('design_jobs as j')->join('orders as o', 'o.id', 'j.order_id')
            ->where('o.user_id', $request->user()->id)->where('j.id', (int) $request->route('job'))
            ->where('j.state', 'approved')->value('j.id');
        abort_unless($job, 404);
        DB::table('design_jobs')->where('id', $job)->update(['buyer_name' => $name]);

        return $this->private(['name' => $name]);
    }

    private function private(array $data, int $status = 200): JsonResponse
    {
        return response()->json($data, $status)->header('Cache-Control', 'private, no-store');
    }
}
