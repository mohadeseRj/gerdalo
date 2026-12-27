<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;
use Modules\Users\Models\User;
use Modules\Users\Support\MarketplaceIdentity;

final class PriceTables
{
    public function __construct(private PriceEngine $engine) {}

    private array $loaded = [];

    public function initialize(ProductModel $model): void
    {
        if ($model->price_revision) return;
        $base = (int) $model->variants->min('price_toman');
        $rates = [
            'production' => [['from' => 1, 'amount' => $base]],
            'design' => [], 'platform' => [], 'packaging' => [], 'rate' => null,
            'factor' => 100, 'include_print' => false,
            'additions' => $model->variants->mapWithKeys(fn ($v) => [
                $this->key($v) => $v->price_toman - $base,
            ])->all(),
        ];
        $this->store($model, $rates, 'انتقال قیمت‌های قبلی', false);
    }

    public function key(Variant $variant): string
    {
        return $variant->raw_combination_key ?? 'variant-'.$variant->id;
    }

    public function current(ProductModel $model): ?array
    {
        if (!$model->price_revision) return null;
        $key = $model->id.':'.$model->price_revision;
        // Versions are immutable. Reverting creates a new revision instead of replacing a cached one.
        return $this->loaded[$key] ??= Cache::remember("catalog:price:$key", 60,
            fn () => $this->revision($model, $model->price_revision));
    }

    public function repriceVariant(Variant $variant, User $actor): void
    {
        $model = ProductModel::lockForUpdate()->findOrFail($variant->product_model_id);
        if ($model->studio_generated || !$model->price_ready) return;
        $rates = $this->current($model);
        $rates['additions'][$this->key($variant)] = $variant->price_toman - $rates['production'][0]['amount'];
        if ($rates['additions'][$this->key($variant)] < 0) {
            throw ValidationException::withMessages(['price_toman' => 'مبلغ ترکیب کمتر از پایهٔ تولید جدول است.']);
        }
        $this->apply($model, $rates, $actor);
    }

    public function revision(ProductModel $model, int $number): array
    {
        $json = DB::table('catalog_price_versions')->where('model_id', $model->id)->where('revision', $number)->value('rates');
        abort_if($json === null, 404);
        return json_decode($json, true, flags: JSON_THROW_ON_ERROR);
    }

    public static function rules(string $prefix = ''): array
    {
        $rules = [
            'factor' => 'required|integer|between:70,300',
            'rate' => 'required|integer|between:0,10000',
            'include_print' => 'required|boolean',
            'additions' => 'present|array|max:2000',
            'additions.*' => 'integer|between:0,1000000000000',
        ];
        foreach (['production', 'design', 'platform', 'packaging'] as $name) {
            $rules[$name] = 'required|array|list|max:100';
            $rules[$name.'.*'] = 'array:from,amount';
            $rules[$name.'.*.from'] = 'required|integer|between:1,1000000000';
            $rules[$name.'.*.amount'] = 'required|integer|between:0,1000000000000';
        }
        return $prefix ? array_combine(array_map(fn ($key) => $prefix.$key, array_keys($rules)), $rules) : $rules;
    }

    public function validate(array $rates, User $actor): void
    {
        foreach (['production', 'design', 'platform', 'packaging'] as $name) {
            $previous = 0;
            foreach ($rates[$name] as $i => $tier) {
                if (($i === 0 && $tier['from'] != 1) || $tier['from'] <= $previous) {
                    throw ValidationException::withMessages([$name => 'پله‌ها باید از یک شروع شوند و به ترتیب افزایش یابند.']);
                }
                $previous = $tier['from'];
            }
        }
        if (array_column($rates['production'], 'from') != array_column($rates['packaging'], 'from')) {
            throw ValidationException::withMessages(['packaging' => 'پله‌های بسته‌بندی باید با تولید یکسان باشند.']);
        }
        if ($rates['factor'] > 200) {
            abort_unless($rates['factor'] >= 250 && $actor->can('catalog.products.publish')
                && !MarketplaceIdentity::missing($actor), 403, 'ضریب ویژه به احراز هویت کامل و تأیید مدیر نیاز دارد.');
        }
    }

    public function apply(ProductModel $model, array $rates, User $actor): void
    {
        $this->validate($rates, $actor);
        $this->storeRates($model, $rates, $actor, true);
    }

    public function applyBulk(ProductModel $model, array $rates, User $actor): void
    {
        if ($model->price_ready) {
            $this->apply($model, $rates, $actor);
            return;
        }
        // A migrated first tier can be edited without marking an incomplete table as purchasable.
        $this->storeRates($model, $rates, $actor, false);
    }

    private function storeRates(ProductModel $model, array $rates, User $actor, bool $ready): void
    {
        $keys = $model->variants->map($this->key(...))->all();
        if (array_diff(array_keys($rates['additions']), $keys)) {
            throw ValidationException::withMessages(['additions' => 'ترکیب انتخاب‌شده به این مدل تعلق ندارد.']);
        }
        foreach ($model->variants as $variant) {
            $base = $rates['production'][0]['amount'] + ($rates['additions'][$this->key($variant)] ?? 0);
            if ($variant->is_active && $variant->selection_enabled && $base <= 0) {
                throw ValidationException::withMessages(['production' => 'قیمت پایهٔ ترکیب‌های فعال باید بیشتر از صفر باشد.']);
            }
            if ($base !== $variant->price_toman) {
                $variant->price_toman = $base;
                $variant->version++;
                $variant->save();
            }
        }
        $this->store($model, $rates, trim($actor->first_name.' '.$actor->last_name) ?: 'مدیر '.$actor->id, $ready);
        if ($ready) $this->refreshModel($model);
    }

    private function store(ProductModel $model, array $rates, string $editor, bool $ready): void
    {
        $model->price_revision++;
        $model->price_ready = $ready;
        $model->save();
        DB::table('catalog_price_versions')->insert([
            'model_id' => $model->id, 'revision' => $model->price_revision,
            'rates' => json_encode($rates, JSON_THROW_ON_ERROR), 'editor' => $editor, 'created_at' => now(),
        ]);
    }

    public function row(ProductModel $model, Variant $variant, array $rates, int $quantity, ?int $factor, ?int $designId = null): array
    {
        $areas = $model->raw_settings['area_details'] ?? [];
        return [
            'model' => $model->id, 'quantity' => $quantity, 'table' => $rates,
            'addition' => $rates['additions'][$this->key($variant)] ?? 0,
            'print' => isset($areas[0]) ? [$areas[0]['fee_toman'] ?? 0] : [],
            'designs' => $factor === null ? [] : [($designId ?? 0) => ['factor' => $factor]],
        ];
    }

    public function estimate(ProductModel $model, Variant $variant, ?int $factor): array
    {
        if (!$model->price_ready) return ['unit' => $variant->price_toman, 'design' => null];
        $rates = $this->current($model);
        $line = $this->engine->quote([$this->row($model, $variant, $rates, 1, $factor)])['lines'][0];
        return ['unit' => $line['unit'], 'design' => $line['net']['design']];
    }

    public function refreshModel(ProductModel $model): void
    {
        $ids = $model->variants->modelKeys();
        Product::whereHas('productModel.variants', fn ($query) => $query->whereIn('id', $ids)
            ->orWhereIn('source_variant_id', $ids))->chunkById(100, function ($products) {
                foreach ($products as $product) $this->refreshProduct($product);
            });
    }

    public function refreshProduct(Product $product): void
    {
        $rows = [];
        $variants = Variant::where('product_model_id', $product->product_model_id)->get();
        $sources = Variant::with('productModel')->whereIn('id', $variants->map(fn ($v) => $v->source_variant_id ?? $v->id))->get()->keyBy('id');
        $tables = [];
        foreach ($variants as $variant) {
            $source = $sources[$variant->source_variant_id ?? $variant->id] ?? null;
            $model = $source?->productModel;
            if (!$model?->price_ready) continue;
            $rates = $tables[$model->id] ??= $this->current($model);
            $row = $this->row($model, $source, $rates, 1, $product->design_version_id ? $product->design_factor : null, $product->design_version_id);
            $rows[] = ['product_id' => $product->id, 'variant_id' => $variant->id, 'unit' => $this->engine->quote([$row])['total']];
        }
        DB::table('catalog_price_cards')->where('product_id', $product->id)->delete();
        if ($rows) DB::table('catalog_price_cards')->insert($rows);
    }
}
