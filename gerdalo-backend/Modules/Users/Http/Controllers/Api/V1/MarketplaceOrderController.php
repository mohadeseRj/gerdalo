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
        'current' => ['pending_payment', 'checking_payment', 'finance_review', 'paid', 'processing', 'preparing', 'refund_due'],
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

        return $this->panelPage($orders->paginate(12, ['id', 'status', 'total_toman', 'created_at'])->withQueryString())
            ->header('Cache-Control', 'private, no-store');
    }
}
