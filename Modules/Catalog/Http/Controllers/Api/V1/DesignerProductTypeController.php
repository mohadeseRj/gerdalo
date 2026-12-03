<?php

namespace Modules\Catalog\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Models\ProductModel;
use Modules\Log\Models\LogEntry;
use Modules\Log\Services\LogService;

final class DesignerProductTypeController extends Controller
{
    public function available(): JsonResponse
    {
        return response()->json(['data' => DesignerProductType::query()->orderBy('product_type')->get()]);
    }

    public function index(): JsonResponse
    {
        $settings = DesignerProductType::query()->get()->keyBy('product_type');
        $types = ProductModel::query()->whereNotNull('product_type')->where('product_type', '!=', '')
            ->orderBy('product_type')->distinct()->pluck('product_type');

        return response()->json(['data' => $types->map(fn ($type) => [
            'product_type' => $type, 'settings' => $settings->get($type),
        ]), 'defaults' => ['max_bytes' => DesignerProductType::MAX_BYTES, 'max_pixels' => DesignerProductType::DEFAULT_PIXELS]]);
    }

    public function update(Request $request, string $type, LogService $logs): JsonResponse
    {
        $data = $request->validate([
            'min_width' => ['required', 'integer', 'min:1', 'max:24000000'],
            'min_height' => ['required', 'integer', 'min:1', 'max:24000000'],
            'max_pixels' => ['required', 'integer', 'min:1', 'max:'.DesignerProductType::MAX_PIXELS],
            'max_bytes' => ['required', 'integer', 'min:1', 'max:'.DesignerProductType::MAX_BYTES],
            'share_min_toman' => ['required', 'integer', 'min:0', 'max:'.DesignerProductType::MAX_PRICE],
            'share_max_toman' => ['required', 'integer', 'gte:share_min_toman', 'max:'.DesignerProductType::MAX_PRICE],
        ]);
        if ($data['min_width'] > intdiv($data['max_pixels'], $data['min_height'])) {
            throw ValidationException::withMessages(['max_pixels' => 'Minimum dimensions exceed the pixel limit.']);
        }
        $data = array_map('intval', $data);
        $settings = DB::transaction(function () use ($request, $type, $logs, $data) {
            ProductModel::query()->where('product_type', $type)->orderBy('id')->lockForUpdate()->firstOrFail();
            $settings = DesignerProductType::query()->lockForUpdate()->find($type);
            $before = $settings?->only(DesignerProductType::FIELDS) ?? [];
            $settings ??= new DesignerProductType();
            $settings->product_type = $type;
            $settings->fill($data);
            if ($settings->isDirty()) {
                $settings->version = $settings->exists ? $settings->version + 1 : 1;
                $settings->save();
                LogEntry::create([
                    'type' => 'audit', 'category' => 'catalog', 'action' => 'designer_type.updated',
                    'actor_id' => $request->user()->id, 'actor_type' => 'user', 'user_type' => 'admin',
                    'status' => 'success', 'meta' => ['product_type' => $type, 'changes' => $logs->buildChangesMeta($before, $data)],
                ]);
            }

            return $settings;
        });

        return response()->json(['data' => $settings]);
    }
}
