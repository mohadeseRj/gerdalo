<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Catalog\Models\Variant;

class VariantController
{
    private function validateInput(Request $request, ?int $id = null): array
    {
        $required = $id === null ? 'required' : 'sometimes';
        return $request->validate([
            'product_model_id' => [$required, 'integer', 'exists:product_models,id'],
            'sku' => [$required, 'string', 'max:255', Rule::unique('catalog_variants')->ignore($id)],
            'price_toman' => [$required, 'integer', 'min:0', 'max:9007199254740991'],
            'stock' => [$required, 'integer', 'min:0', 'max:2147483647'],
            'is_active' => ['sometimes', 'boolean'],
            'reason' => [$id === null ? 'required' : 'required_with:stock', 'string', 'max:500'],
            'version' => [$id === null ? 'prohibited' : 'required', 'integer', 'min:1'],
        ]);
    }

    public function store(Request $request)
    {
        $data = $this->validateInput($request);
        return DB::transaction(function () use ($data, $request) {
            $variant = Variant::create(array_replace($data, ['stock' => (int) $data['stock'], 'price_toman' => (int) $data['price_toman']]));
            $this->audit($variant->id, $request->user()->id, 0, (int) $data['stock'], $data['reason']);
            return response()->json($variant->fresh(), 201);
        });
    }

    public function update(Request $request, int $id)
    {
        $data = $this->validateInput($request, $id);
        return DB::transaction(function () use ($data, $request, $id) {
            $variant = Variant::findOrFail($id);
            $changes = array_diff_key($data, array_flip(['reason', 'version']));
            $changes['version'] = (int) $data['version'] + 1;
            $changes['updated_at'] = now();
            // Compare-and-swap prevents lost updates, including concurrent stock edits.
            $updated = DB::table('catalog_variants')->where('id', $id)->where('version', $data['version'])->update($changes);
            abort_if($updated !== 1, 409, 'Variant changed; reload before editing.');
            if (array_key_exists('stock', $data) && (int) $data['stock'] !== $variant->stock) {
                $this->audit($id, $request->user()->id, $variant->stock, (int) $data['stock'], $data['reason']);
            }
            return response()->json(Variant::findOrFail($id));
        });
    }

    private function audit(int $id, int $actor, int $before, int $after, string $reason): void
    {
        DB::table('inventory_changes')->insert(['variant_id' => $id, 'actor_id' => $actor,
            'before' => $before, 'after' => $after, 'delta' => $after - $before, 'reason' => $reason,
            'created_at' => now(), 'updated_at' => now()]);
    }
}
