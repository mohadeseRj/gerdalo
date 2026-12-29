<?php

namespace Modules\Catalog\Http\Controllers;

use App\Support\InputText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\DiscountCodes;
use Modules\Log\Services\LogService;

/** Discount codes in the panel (F-257, F-403). */
final class DiscountCodeController
{
    public function index(): JsonResponse
    {
        return response()->json([
            'codes' => $this->rows()->orderByDesc('c.id')->get()->map($this->present(...)),
            'categories' => DB::table('catalog_categories')->orderBy('position')->get(['id', 'name']),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function save(Request $request, ?int $id = null): JsonResponse
    {
        foreach (['value', 'max_uses', 'max_amount'] as $field) {
            $value = $request->input($field);
            if (is_string($value)) $request->merge([$field => InputText::number($value) === '' ? null : InputText::number($value)]);
        }
        $code = DiscountCodes::normalize((string) $request->input('code'));
        // An empty code on a new record is generated here.
        if ($code === '' && !$id) {
            do $code = Str::upper(Str::random(8)); while (DB::table('discount_codes')->where('code', $code)->exists());
        }
        $request->merge(['code' => $code]);
        $percent = $request->input('type') === 'percent';
        $data = $request->validate([
            'code' => ['required', 'max:40', 'regex:/^[\p{L}\p{N}_-]+$/u', Rule::unique('discount_codes', 'code')->ignore($id)],
            'type' => 'required|in:percent,amount',
            'value' => 'required|integer|min:1|max:'.($percent ? 100 : 9007199254740991),
            'starts_at' => 'required|date',
            'ends_at' => 'required|date|after:starts_at',
            'max_uses' => 'present|nullable|integer|min:1|max:9007199254740991',
            'max_amount' => 'present|nullable|integer|min:1|max:9007199254740991',
            'categories' => 'present|nullable|array|list|min:1',
            'categories.*' => 'integer|distinct|exists:catalog_categories,id',
            'parts' => 'required|array|list|min:1',
            'parts.*' => ['distinct', Rule::in(DiscountCodes::PARTS)],
            'is_active' => 'required|boolean',
            'version' => $id ? 'required|integer' : 'nullable',
        ]);
        $values = [
            'code' => $data['code'], 'type' => $data['type'], 'value' => (int) $data['value'],
            'starts_at' => Carbon::parse($data['starts_at'])->utc()->startOfSecond(),
            'ends_at' => Carbon::parse($data['ends_at'])->utc()->startOfSecond(),
            'max_uses' => $data['max_uses'] === null ? null : (int) $data['max_uses'],
            'max_amount' => $data['max_amount'] === null ? null : (int) $data['max_amount'],
            'categories' => $data['categories'] === null ? null : json_encode(array_map('intval', $data['categories'])),
            'parts' => json_encode(array_values($data['parts'])),
            'is_active' => (bool) $data['is_active'],
        ];

        $created = $id === null;
        $saved = DB::transaction(function () use ($request, $id, $data, $values) {
            $old = null;
            if ($id) {
                $old = DB::table('discount_codes')->where('id', $id)->lockForUpdate()->first();
                abort_unless($old, 404);
                abort_if((int) $old->version !== (int) $data['version'], 409);
                if ($old->code !== $values['code'] && DB::table('discount_code_uses')->where('code_id', $id)->exists()) {
                    throw ValidationException::withMessages(['code' => 'نام کدی که استفاده شده تغییر نمی‌کند.']);
                }
                DB::table('discount_codes')->where('id', $id)->update($values + ['version' => $old->version + 1, 'updated_at' => now()]);
            } else {
                $id = DB::table('discount_codes')->insertGetId($values + [
                    'actor_id' => $request->user()->id, 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
            $row = $this->rows()->where('c.id', $id)->first();
            LogService::audit($request->user(), 'catalog', 'discount_code.saved', [
                'from' => $old ? (array) $old : null, 'to' => $this->present($row),
            ], 'discount_code', $id);

            return $row;
        });

        return response()->json($this->present($saved), $created ? 201 : 200);
    }

    /** A used code is only turned off, never deleted. */
    public function destroy(Request $request, int $id): JsonResponse
    {
        DB::transaction(function () use ($request, $id) {
            $row = DB::table('discount_codes')->where('id', $id)->lockForUpdate()->first();
            abort_unless($row, 404);
            if (DB::table('discount_code_uses')->where('code_id', $id)->exists()) {
                throw ValidationException::withMessages(['code' => 'کد استفاده‌شده حذف نمی‌شود؛ آن را غیرفعال کنید.']);
            }
            DB::table('checkout_shipping')->where('discount_code_id', $id)->update(['discount_code_id' => null]);
            DB::table('discount_codes')->where('id', $id)->delete();
            LogService::audit($request->user(), 'catalog', 'discount_code.deleted', ['from' => (array) $row], 'discount_code', $id);
        });

        return response()->json(null, 204);
    }

    /** Uses and their total count paid orders that were not cancelled; `held` counts every row, which keeps the code. */
    private function rows(): \Illuminate\Database\Query\Builder
    {
        $uses = fn (string $column) => DB::table('discount_code_uses')->whereColumn('code_id', 'c.id')->selectRaw($column);

        return DB::table('discount_codes as c')->select('c.*')
            ->selectSub($uses('count(case when freed_at is null then consumed_at end)'), 'uses')
            ->selectSub($uses('coalesce(sum(case when consumed_at is null or freed_at is not null then 0 else amount_toman end), 0)'), 'discounted')
            ->selectSub($uses('count(*)'), 'held');
    }

    private function present(object $row): array
    {
        $time = fn (string $value) => Carbon::parse($value, 'UTC')->toIso8601ZuluString();

        return [
            'id' => (int) $row->id, 'code' => $row->code, 'type' => $row->type, 'value' => (int) $row->value,
            'starts_at' => $time($row->starts_at), 'ends_at' => $time($row->ends_at),
            'max_uses' => $row->max_uses === null ? null : (int) $row->max_uses,
            'max_amount' => $row->max_amount === null ? null : (int) $row->max_amount,
            'categories' => $row->categories === null ? null : json_decode($row->categories, true),
            'parts' => json_decode($row->parts, true), 'is_active' => (bool) $row->is_active, 'version' => (int) $row->version,
            'uses' => (int) $row->uses, 'discounted' => (int) $row->discounted, 'deletable' => !$row->held,
        ];
    }
}
