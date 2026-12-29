<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\Orders\OrderConflict;
use Modules\Catalog\Services\Orders\OrderWorkflow;

/** What a buyer does with a paid order: give it up before preparation, or say whether it arrived. */
final class OrderBuyerController
{
    public function __construct(private readonly OrderWorkflow $orders) {}

    public function cancel(Request $request): JsonResponse
    {
        $data = $request->validate(['reason' => 'nullable|string|max:500']);

        return $this->answer(fn () => $this->orders->cancel((int) $request->route('order'), $request->user(), $data['reason'] ?? null));
    }

    public function delivery(Request $request): JsonResponse
    {
        $data = $request->validate(['received' => 'required|boolean']);

        return $this->answer(fn () => $this->orders->received((int) $request->route('order'), $request->user(), (bool) $data['received']));
    }

    private function answer(\Closure $action): JsonResponse
    {
        try {
            return response()->json(['status' => $action()->status])->header('Cache-Control', 'private, no-store');
        } catch (OrderConflict $conflict) {
            return response()->json(['code' => 'order_changed', 'status' => $conflict->status], 409);
        } catch (CartError $error) {
            return response()->json(['code' => $error->reason], 404);
        }
    }
}
