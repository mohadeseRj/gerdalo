<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\PriceEngine;
use Modules\Catalog\Services\PriceTables;
use Modules\Users\Support\MarketplaceIdentity;

final class PriceTableController
{
    public function __construct(private PriceTables $tables, private PriceEngine $engine) {}

    public function index()
    {
        return ProductModel::where('studio_generated', false)->orderBy('name')->get(['id', 'name', 'price_ready']);
    }

    public function show(int $id)
    {
        $model = $this->model($id);
        return response()->json([
            'revision' => $model->price_revision, 'ready' => (bool) $model->price_ready,
            'rates' => $this->tables->current($model),
            'variants' => $model->variants->map(fn ($v) => [
                'key' => $this->tables->key($v), 'name' => implode(' / ', array_filter([$v->color, $v->size, $v->model])) ?: $v->sku,
                'price' => $v->price_toman,
            ]),
            'versions' => DB::table('catalog_price_versions')->where('model_id', $id)->orderByDesc('revision')
                ->get(['revision', 'editor', 'created_at']),
            'affected' => $model->affectedProducts(),
        ])->header('Cache-Control', 'no-store');
    }

    public function history(int $id, int $revision)
    {
        return $this->tables->revision($this->model($id), $revision);
    }

    public function simulate(Request $request, int $id)
    {
        $model = $id ? $this->model($id) : new ProductModel;
        $input = $request->validate([
            'print_fee' => 'sometimes|integer|between:0,1000000000',
            'rates' => 'required|array', 'quantity' => 'required|integer|between:1,1000000',
            'factor' => 'required|integer|between:0,1000', 'key' => 'nullable|string|max:150',
        ] + PriceTables::rules('rates.'));
        $rates = $input['rates'];
        $this->tables->validate($rates, $request->user());
        $variant = $model->variants->first(fn ($v) => $this->tables->key($v) === ($input['key'] ?? null)) ?? $model->variants->first();
        $row = $variant ? $this->tables->row($model, $variant, $rates, $input['quantity'], $input['factor']) : [
            'model' => $id, 'table' => $rates, 'quantity' => $input['quantity'], 'designs' => [0 => ['factor' => $input['factor']]],
        ];
        if (isset($input['print_fee'])) $row['print'] = [$input['print_fee']];
        if (isset($rates['additions'][$input['key'] ?? ''])) $row['addition'] = $rates['additions'][$input['key']];
        $simulation = $this->engine->quote([$row]);
        $row['quantity'] = 1;
        $row['designs'][0]['factor'] = 100;
        $new = $this->engine->quote([$row])['total'];
        $previous = $variant?->price_toman;
        if ($model->price_ready) {
            $row['table'] = $this->tables->current($model);
            $row['addition'] = $row['table']['additions'][$variant ? $this->tables->key($variant) : ''] ?? 0;
            $previous = $this->engine->quote([$row])['total'];
        }
        return ['old' => $previous, 'new' => $new, 'affected' => $id ? $model->affectedProducts() : 0, 'quote' => $simulation];
    }

    public function apply(Request $request, int $id)
    {
        $input = $request->validate(['revision' => 'required|integer|min:0', 'rates' => 'required|array'] + PriceTables::rules('rates.'));
        DB::transaction(function () use ($id, $input, $request) {
            $model = ProductModel::where('studio_generated', false)->lockForUpdate()->findOrFail($id);
            abort_if($model->price_revision != $input['revision'], 409, 'جدول قیمت تغییر کرده است. صفحه را دوباره بارگذاری کنید.');
            $this->tables->apply($model, $input['rates'], $request->user());
        }, 3);
        return $this->show($id);
    }

    public function approve(Request $request, int $id)
    {
        $input = $request->validate(['basis' => 'required|in:brand,limited', 'limit' => 'required|integer|between:301,1000']);
        $product = Product::with('designer')->whereNotNull('review_status')->findOrFail($id);
        abort_unless($product->designer?->designer_status === 'approved' && !MarketplaceIdentity::missing($product->designer), 422);
        abort_if($product->design_factor > $input['limit'], 422);
        DB::table('catalog_factor_approvals')->updateOrInsert(['product_id' => $id], $input + [
            'approved_by' => $request->user()->id, 'created_at' => now(),
        ]);
        return response()->noContent();
    }

    private function model(int $id): ProductModel
    {
        return ProductModel::where('studio_generated', false)->with('variants')->findOrFail($id);
    }
}
