<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\Users\Models\Order;

final class MarketplaceOrderController extends Controller
{
    private const STATUSES = [
        'all' => [],
        'current' => ['pending_payment', 'checking_payment', 'finance_review', 'paid', 'processing', 'needs_revision', 'preparing', 'refund_due'],
        'shipped' => ['shipped', 'delivered'],
        'cancelled' => ['cancelled'],
    ];

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'tab' => ['sometimes', 'string', Rule::in(array_keys(self::STATUSES))],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $statuses = self::STATUSES[$filters['tab'] ?? 'all'];
        $orders = Order::query()->where('user_id', $request->user()->id)->latest('id');
        if ($statuses !== []) {
            $orders->whereIn('status', $statuses);
        }

        $page = $orders->paginate(12, ['id', 'status', 'total_toman', 'created_at', 'tracking_code', 'delivery_asked_at', 'delivery_answer'])
            ->withQueryString()->through(fn (Order $order) => [
                'id' => $order->id, 'status' => $order->status, 'total_toman' => $order->total_toman,
                'created_at' => $order->created_at, 'tracking_code' => $order->tracking_code,
                // The "did it arrive?" question is open until it is answered (F-309).
                'delivery_question' => $order->status === 'shipped' && $order->delivery_asked_at !== null && $order->delivery_answer === null,
            ]);

        return $this->panelPage($page)->header('Cache-Control', 'private, no-store');
    }
}
