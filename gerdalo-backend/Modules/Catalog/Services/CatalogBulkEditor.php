<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;

final class CatalogBulkEditor
{
    private const SECTIONS = ['production', 'design', 'platform', 'packaging'];

    public function __construct(private PriceTables $prices, private RawCatalogInventory $inventory) {}

    public function models()
    {
        return ProductModel::where('studio_generated', false)->orderBy('name');
    }

    public function rows(ProductModel $model): array
    {
        $items = [];
        foreach ($model->variants as $variant) {
            if (!$variant->selection_enabled || $variant->source_variant_id) continue;
            $items[] = [
                'kind' => 'stock', 'model_id' => $model->id, 'variant_id' => $variant->id,
                'tier' => null, 'version' => $variant->version, 'amount' => $variant->stock,
                'reserved' => (int) $variant->reserved_stock, 'label' => $variant->sku,
            ];
        }
        $rates = $this->prices->current($model);
        foreach (self::SECTIONS as $kind) {
            foreach ($rates[$kind] ?? [] as $tier) {
                $items[] = [
                    'kind' => $kind, 'model_id' => $model->id, 'variant_id' => null,
                    'tier' => (int) $tier['from'], 'version' => $model->price_revision,
                    'amount' => (int) $tier['amount'], 'label' => $model->name,
                ];
            }
        }
        return $items;
    }

    private function key(array $row): string
    {
        return implode(':', [$row['kind'], $row['model_id'], $row['variant_id'] ?? '', $row['tier'] ?? '']);
    }

    public function process(array $input, User $actor, bool $apply): array
    {
        return DB::transaction(function () use ($input, $actor, $apply) {
            $ids = collect($input)->pluck('model_id')->filter(fn ($id) => is_scalar($id) && ctype_digit((string) $id))->unique();
            $models = $this->models()->whereKey($ids->all())->reorder()->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $models->values()->load(['variants' => fn ($q) => $q->orderBy('id')->lockForUpdate()]);
            $current = [];
            foreach ($models as $model) {
                foreach ($this->rows($model) as $row) $current[$this->key($row)] = $row;
            }
            $changes = $errors = $seen = [];
            foreach ($input as $line => $row) {
                $check = validator($row, [
                    'kind' => 'required|in:stock,production,design,platform,packaging',
                    'model_id' => 'required|integer|min:1', 'variant_id' => 'nullable|integer|min:1',
                    'tier' => 'nullable|integer|min:1', 'version' => 'required|integer|min:0',
                    'amount' => 'required|integer|between:0,1000000000000',
                ]);
                if ($check->fails()) {
                    $errors[] = ['line' => $line, 'message' => 'شناسه، پله یا مبلغ نامعتبر است. قیمت و موجودی باید عدد صحیح نامنفی باشند.'];
                    continue;
                }
                $key = $this->key($row);
                $old = $current[$key] ?? null;
                if (!$old || isset($seen[$key]) || $row['version'] != $old['version']) {
                    $errors[] = ['line' => $line, 'message' => 'شناسه یا پله نامعتبر، تکراری یا نسخهٔ ردیف قدیمی است.'];
                    continue;
                }
                $seen[$key] = true;
                $amount = (int) $row['amount'];
                if ($old['kind'] === 'stock' && ($amount > 2147483647 || $amount < $old['reserved'])) {
                    $errors[] = ['line' => $line, 'message' => 'موجودی باید در محدودهٔ مجاز و حداقل برابر رزرو باشد.'];
                    continue;
                }
                if ($amount === $old['amount']) continue;
                $permission = $old['kind'] === 'stock' ? 'catalog.inventory.adjust' : 'catalog.variants.manage';
                abort_unless($actor->can($permission), 403);
                $changes[] = $old + ['line' => $line, 'after' => $amount];
            }
            $rates = [];
            foreach ($changes as $change) {
                $id = $change['model_id'];
                $kind = $change['kind'];
                if ($kind === 'stock') continue;
                $rates[$id] ??= $this->prices->current($models[$id]);
                foreach ($rates[$id][$kind] as &$tier) {
                    if ($tier['from'] == $change['tier']) $tier['amount'] = $change['after'];
                }
                unset($tier);
            }
            foreach ($rates as $id => $table) {
                if ($table['production'][0]['amount'] <= 0 && $models[$id]->variants->contains(fn ($v) => $v->is_active && $v->selection_enabled
                    && !($table['additions'][$this->prices->key($v)] ?? 0))) {
                    $line = collect($changes)->first(fn ($r) => $r['model_id'] == $id && $r['kind'] === 'production' && $r['tier'] === 1);
                    $errors[] = ['line' => $line['line'] ?? 0, 'message' => 'قیمت پایهٔ ترکیب فعال باید بیشتر از صفر باشد.'];
                }
            }
            if ($apply && $errors) throw ValidationException::withMessages(['rows' => 'فایل دارای خطاست. هیچ ردیفی ثبت نشد.']);
            if ($apply && $changes) {
                foreach ($models->only(collect($changes)->pluck('model_id')->unique()->all()) as $model) {
                    if ($model->raw_status === null) continue;
                    $model->raw_version++;
                    $model->save();
                }
                foreach ($rates as $id => $table) {
                    $this->prices->applyBulk($models[$id], $table, $actor);
                }
                foreach ($changes as $row) {
                    if ($row['kind'] !== 'stock') continue;
                    $model = $models[$row['model_id']];
                    $variant = $model->variants->find($row['variant_id']);
                    $this->inventory->adjustBulk($model, $variant, $row['after'], $actor);
                }
                LogService::audit($actor, 'catalog', 'bulk.apply', ['changes' => $changes]);
                DiscountRules::invalidate();
            }
            return compact('changes', 'errors');
        }, 3);
    }
}
