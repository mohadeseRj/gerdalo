<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\CatalogVariantOptions;
use Modules\Catalog\Services\DiscountRules;
use Modules\Catalog\Services\ListingPrice;
use Modules\Catalog\Services\ProductOffer;
use Modules\Log\Services\LogService;

final class DiscountController
{
    public function index()
    {
        return response()->json([
            'products' => Product::orderBy('name')->get(['id', 'name']),
            'categories' => Category::orderBy('position')->get(['id', 'name']),
            'colors' => CatalogVariantOptions::choices('color'),
            'rules' => DB::table('catalog_discount_rules')->latest('id')->get(['scope', 'target', 'percent', 'starts_at', 'ends_at']),
            'now' => now()->toIso8601String(),
        ])->header('Cache-Control', 'no-store');
    }

    public function preview(Request $request)
    {
        return $this->process($request, false);
    }

    public function apply(Request $request)
    {
        return $this->process($request, true);
    }

    private function process(Request $request, bool $save)
    {
        $data = $request->validate([
            'scope' => ['required', Rule::in(['product', 'category', 'color'])],
            'targets' => 'required|array|list|max:500',
            'targets.*' => 'required|distinct|string|max:80',
            'percent' => 'required|integer|between:1,100',
            'starts_at' => 'required|date',
            'ends_at' => 'required|date|after:starts_at',
        ]);
        $from = Carbon::parse($data['starts_at'])->utc()->startOfSecond();
        $until = Carbon::parse($data['ends_at'])->utc()->startOfSecond();
        if ($until->lte(now()) || $until->lte($from)) {
            throw ValidationException::withMessages(['ends_at' => 'پایان تخفیف باید پس از شروع و زمان فعلی باشد.']);
        }
        $ids = $data['targets'];
        $scope = $data['scope'];
        $valid = match ($scope) {
            'product' => Product::whereKey($ids)->pluck('id'),
            'category' => Category::whereKey($ids)->pluck('id'),
            'color' => collect(CatalogVariantOptions::choices('color'))->pluck('key'),
        };
        if (array_diff($ids, $valid->all())) {
            throw ValidationException::withMessages(['targets' => 'گزینهٔ انتخاب‌شده معتبر نیست.']);
        }

        return DB::transaction(function () use ($data, $ids, $scope, $from, $until, $request, $save) {
            DiscountRules::lock();
            $batch = (string) Str::uuid();
            $records = array_map(fn ($target) => [
                'batch' => $batch, 'actor_id' => $request->user()->id,
                'scope' => $scope, 'target' => $target, 'percent' => $data['percent'],
                'starts_at' => $from, 'ends_at' => $until, 'created_at' => now(), 'updated_at' => now(),
            ], $ids);
            DB::table('catalog_discount_rules')->insert($records);
            DiscountRules::assertCompatible();
            $rows = DB::table('products')->join('catalog_variants as v', 'v.product_model_id', 'products.product_model_id')
                ->join('catalog_discount_rules as d', fn ($join) => $join->whereRaw(DiscountRules::matches('d', 'v')))
                ->where('d.batch', $batch)->whereNull('products.deleted_at')->where('v.is_active', true)
                ->where('v.selection_enabled', true)->orderBy('products.id')->orderBy('v.id')
                ->select('products.id as product_id', 'products.name', 'v.id as variant_id', 'v.sku', 'v.color', 'v.size')
                ->selectRaw(ProductOffer::unitSql('v').' AS original')->get()->map(function ($row) use ($data) {
                    $row->original = (int) $row->original;
                    $row->final = ListingPrice::finalToman($row->original, 0, $data['percent']);
                    $row->discount = $row->original - $row->final;
                    $row->percent = ListingPrice::displayedPercent($row->original, $row->final);
                    return $row;
                });
            if ($rows->isEmpty()) {
                throw ValidationException::withMessages(['targets' => 'ترکیب فعالی برای انتخاب شما پیدا نشد.']);
            }
            if ($save) {
                LogService::audit($request->user(), 'catalog', 'discount.apply', [
                    'scope' => $scope, 'targets' => $ids, 'percent' => $data['percent'],
                    'starts_at' => $from->toIso8601String(), 'ends_at' => $until->toIso8601String(),
                ]);
                DiscountRules::invalidate();
            } else {
                DB::table('catalog_discount_rules')->where('batch', $batch)->delete();
            }
            return response()->json(['rows' => $rows]);
        }, 3);
    }
}
