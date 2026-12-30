<?php

namespace Modules\Catalog\Services;

use App\Models\Language;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;
use Modules\Users\Models\User;

final class RawCatalogInventory
{
    /** Stop only the offers tied to the withdrawn model, in the same transaction as the model. */
    public function stopDesignerProducts(ProductModel $model): void
    {
        $products = \Modules\Catalog\Models\Product::query()->whereNotNull('designer_id')
            ->where('status', 'published')->where(function ($query) use ($model) {
                $query->where('product_model_id', $model->id)
                    ->orWhereHas('selectedModels', fn ($models) => $models->whereKey($model->id))
                    ->orWhereHas('productModel.variants', fn ($variants) =>
                        $variants->whereIn('source_variant_id', $model->variants()->select('id')));
            })->orderBy('id')->lockForUpdate()->get();
        foreach ($products as $product) {
            $link = DB::table('studio_work_products')->where('product_id', $product->id)->first();
            DB::table('model_suspensions')->updateOrInsert([
                'model_id' => $model->id, 'product_id' => $product->id,
            ], [
                'version' => $product->version + 1, 'visible' => $product->is_visible,
                'published_at' => $product->published_at, 'customizable' => $link?->customizable ?? false,
            ]);
            $product->status = 'draft';
            $product->is_visible = false;
            $product->published_at = null;
            $product->version++;
            $product->save();

            if ($link) {
                DB::table('studio_work_products')->where('product_id', $product->id)
                    ->update(['stopped' => true, 'customizable' => false]);
                $work = \Modules\Catalog\Models\StudioWork::lockForUpdate()->findOrFail($link->studio_work_id);
                $work->issues = [$model->id => 'مدل خام غیرفعال شد.'] + ($work->issues ?? []);
                if ($work->status === 'published' && !$work->products()->where('stopped', false)->exists()) {
                    $work->status = 'stopped';
                }
                $work->revision++;
                $work->save();
            }

            $designer = User::find($product->designer_id);
            if ($designer) {
                \Modules\Users\Notifications\NoticePublisher::publish($designer, 'model_stopped', [
                    'name' => $product->name, 'model' => $model->name,
                ]);
            }
        }
    }

    public function restoreDesignerProducts(ProductModel $model): void
    {
        $rows = DB::table('model_suspensions')->where('model_id', $model->id)->orderBy('product_id')->lockForUpdate()->get();
        foreach ($rows as $row) {
            $product = \Modules\Catalog\Models\Product::lockForUpdate()->find($row->product_id);
            if (!$product || $product->version !== (int) $row->version || $product->status !== 'draft') continue;
            $link = DB::table('studio_work_products')->where('product_id', $product->id)->first();
            if ($link) {
                $work = \Modules\Catalog\Models\StudioWork::lockForUpdate()->find($link->studio_work_id);
                if (!$work || $work->stop_reason || !in_array($work->status, ['published', 'stopped'], true)) continue;
                $issues = $work->issues ?? [];
                if (($issues[$model->id] ?? null) !== 'مدل خام غیرفعال شد.') continue;
                unset($issues[$model->id]);
                $work->issues = $issues;
                $work->status = 'published';
                $work->revision++;
                $work->save();
                $work->products()->where('product_id', $product->id)->update([
                    'stopped' => false, 'customizable' => $row->customizable,
                ]);
            }
            $product->status = 'published';
            $product->is_visible = $row->visible;
            $product->published_at = $row->published_at;
            $product->version++;
            $product->save();
        }
        DB::table('model_suspensions')->where('model_id', $model->id)->delete();
    }

    public function changeReservation(int $variantId, int $delta): void
    {
        DB::transaction(function () use ($variantId, $delta) {
            $variant = Variant::findOrFail($variantId);
            $source = Variant::lockForUpdate()->findOrFail($variant->source_variant_id ?? $variant->id);
            $next = (int) $source->reserved_stock + $delta;
            if ($next < 0 || $next > $source->stock || ($delta > 0 && (!$source->is_active || !$source->selection_enabled))) {
                throw ValidationException::withMessages(['stock' => 'موجودی قابل رزرو کافی نیست.']);
            }
            $source->reserved_stock = $next;
            $source->version++;
            $source->save();
            if ($delta < 0 && $source->stock === $next - $delta && $source->raw_combination_key) {
                $model = ProductModel::publishedRaw()->find($source->product_model_id);
                if ($model) RestockRequests::dispatch([$source->id]);
            }
        }, 3);
    }

    public function adjustBulk(ProductModel $model, Variant $variant, int $stock, User $actor): void
    {
        $before = $variant->stock;
        $variant->stock = $stock;
        $variant->version++;
        $variant->save();
        DB::table('inventory_changes')->insert([
            'variant_id' => $variant->id, 'actor_id' => $actor->id, 'before' => $before, 'after' => $stock,
            'delta' => $stock - $before, 'reason' => 'ویرایش گروهی موجودی', 'created_at' => now(), 'updated_at' => now(),
        ]);
        if ($model->raw_status === 'published' && $variant->is_active && $variant->raw_combination_key
            && $before <= $variant->reserved_stock && $stock > $variant->reserved_stock) {
            RestockRequests::dispatch([$variant->id]);
        }
    }

    public function coordinates(array $settings): array
    {
        $colors = $settings['color_keys'] ?: [null];
        $sizes = $settings['size_keys'] ?: [null];
        $groups = array_column($settings['options'], 'values');
        $total = count($colors) * count($sizes) * array_product(array_map('count', $groups));
        if ($total > 300) {
            throw ValidationException::withMessages(['combinations' => 'تعداد ترکیب‌های رنگ، سایز و گزینه‌ها باید حداکثر ۳۰۰ مورد باشد.']);
        }

        $choices = [[]];
        foreach ($groups as $values) {
            $choices = array_merge(...array_map(
                fn (array $selected) => array_map(fn (string $value) => [...$selected, $value], $values),
                $choices,
            ));
        }
        $result = [];
        foreach ($colors as $color) {
            foreach ($sizes as $size) {
                foreach ($choices as $values) {
                    $result[$this->key($color, $size, $values)] = ['color_key' => $color, 'size_key' => $size, 'values' => $values];
                }
            }
        }

        return $result;
    }

    public function validate(array $settings, array $rows): array
    {
        foreach ($settings['options'] as $index => $option) {
            if (count(array_unique(array_map('mb_strtolower', $option['values']))) !== count($option['values'])) {
                throw ValidationException::withMessages(["options.$index.values" => 'مقدارهای هر گزینه باید متفاوت باشند.']);
            }
        }
        if (count(array_unique(array_map('mb_strtolower', array_column($settings['options'], 'name')))) !== count($settings['options'])) {
            throw ValidationException::withMessages(['options' => 'نام گزینه‌ها باید متفاوت باشد.']);
        }
        $expected = $this->coordinates($settings);
        $result = [];
        foreach ($rows as $index => $row) {
            $key = $this->key($row['color_key'], $row['size_key'], $row['values']);
            if (! isset($expected[$key]) || isset($result[$key])) {
                throw ValidationException::withMessages(["combinations.$index" => 'این ترکیب نامعتبر یا تکراری است.']);
            }
            $result[$key] = [
                'price_toman' => (int) $row['price_toman'], 'stock' => (int) $row['stock'], 'is_active' => (bool) $row['is_active'],
            ];
        }
        if (count($expected) !== count($result)) {
            throw ValidationException::withMessages(['combinations' => 'قیمت و موجودی همهٔ ترکیب‌ها را وارد کنید.']);
        }

        return $result;
    }

    public function present(ProductModel $model): array
    {
        $variants = $model->variants()->whereNotNull('raw_combination_key')->where('selection_enabled', true)
            ->get(['raw_combination_key', 'price_toman', 'stock', 'reserved_stock', 'is_active'])->keyBy('raw_combination_key');
        $rows = [];
        foreach ($this->coordinates($model->raw_settings) as $key => $coordinates) {
            if ($variant = $variants->get($key)) {
                $rows[] = $coordinates + $variant->only(['price_toman', 'stock', 'reserved_stock', 'is_active']);
            }
        }

        return $rows;
    }

    public function sync(ProductModel $model, array $rows, array $choices, User $actor): void
    {
        $current = $model->variants()->whereNotNull('raw_combination_key')->lockForUpdate()->get()->keyBy('raw_combination_key');
        $coordinates = $this->coordinates($model->raw_settings);
        $languages = AdminTranslationService::languages()->pluck('code')->all();
        $defaultLocale = Language::defaultCode();
        $labels = [
            'color' => array_column($choices['color'], 'labels', 'key'),
            'size' => array_column($choices['size'], 'labels', 'key'),
        ];
        foreach ($rows as $key => $values) {
            $variant = $current->get($key) ?? new Variant;
            $before = $variant->stock ?? 0;
            if ($values['stock'] < (int) $variant->reserved_stock) {
                throw ValidationException::withMessages(['combinations' => 'موجودی از تعداد رزروشده کمتر است.']);
            }
            $variant->fill($values);
            $variant->selection_enabled = true;
            if (! $variant->isDirty()) {
                continue;
            }
            abort_unless($actor->can('catalog.variants.manage'), 403);
            abort_if($before !== $values['stock'] && ! $actor->can('catalog.inventory.adjust'), 403);
            $combination = $coordinates[$key];
            $texts = [];
            foreach ($languages as $locale) {
                $texts[$locale] = [
                    'color' => $this->label($labels['color'], $combination['color_key'], $locale),
                    'size' => $this->label($labels['size'], $combination['size_key'], $locale),
                    'model' => $combination['values'] === [] ? null : implode(' / ', $combination['values']),
                ];
            }
            $variant->fill($texts[$defaultLocale] ?? []);
            if (! $variant->exists) {
                $variant->product_model_id = $model->id;
                $variant->raw_combination_key = $key;
                $variant->sku = "RAW-{$model->id}-{$key}";
            } else {
                $variant->version++;
            }
            $variant->save();
            if ($before <= $variant->reserved_stock && $variant->stock > $variant->reserved_stock && $variant->is_active && $model->raw_status === 'published') {
                RestockRequests::dispatch([$variant->id]);
            }
            $translations = [];
            foreach ($texts as $locale => $text) {
                $translations[] = $text + ['locale' => $locale, 'entity_type' => 'variant', 'variant_id' => $variant->id, 'status' => 'published'];
            }
            DB::table('content_translations')->upsert($translations, ['variant_id', 'locale'], ['color', 'size', 'model']);
            if ($before !== $variant->stock) {
                DB::table('inventory_changes')->insert([
                    'variant_id' => $variant->id, 'actor_id' => $actor->id, 'before' => $before, 'after' => $variant->stock,
                    'delta' => $variant->stock - $before, 'reason' => 'ویرایش کالای خام', 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
        }

        $retired = $current->toBase()->except(array_keys($rows))->where('selection_enabled', true);
        if ($retired->isNotEmpty()) {
            if ($retired->contains(fn ($variant) => $variant->reserved_stock > 0)) {
                throw ValidationException::withMessages(['combinations' => 'ترکیب رزروشده را نمی‌توان برداشت.']);
            }
            abort_unless($actor->can('catalog.variants.manage'), 403);
            DB::table('catalog_variants')->whereIntegerInRaw('id', $retired->pluck('id')->all())
                ->update(['selection_enabled' => false, 'is_active' => false, 'version' => DB::raw('version + 1'), 'updated_at' => now()]);
        }
    }

    private function key(?string $color, ?string $size, array $values): string
    {
        return hash('sha256', json_encode([$color, $size, $values], JSON_THROW_ON_ERROR));
    }

    private function label(array $labels, ?string $key, string $locale): ?string
    {
        return $key === null ? null : ($labels[$key][$locale] ?? $labels[$key]['en']);
    }
}
