<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Users\Models\Order;

final class MarketplaceOrderController extends Controller
{
    private const STATUSES = [
        'all' => [],
        'current' => ['pending_payment', 'checking_payment', 'finance_review', 'paid', 'processing', 'needs_revision', 'preparing', 'shipped'],
        'delivered' => ['delivered'],
        'cancelled' => ['cancelled', 'refund_due', 'refunded'],
    ];

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'tab' => ['sometimes', 'string', Rule::in(array_keys(self::STATUSES))],
            'page' => ['sometimes', 'integer', 'min:1'],
            'number' => ['sometimes', 'integer', 'min:1'],
        ]);
        $locale = app()->getLocale() === 'en' ? 'en' : 'fa';
        $statuses = self::STATUSES[$filters['tab'] ?? 'all'];
        $orders = Order::query()->where('user_id', $request->user()->id)->latest('id');
        if ($statuses !== []) {
            $orders->whereIn('status', $statuses);
        }

        if (isset($filters['number'])) {
            $orders->where('id', $filters['number']);
        }

        $page = $orders->paginate(12, ['id', 'status', 'total_toman', 'created_at', 'tracking_code', 'delivery_asked_at', 'delivery_answer', 'quote', 'design_stage', 'paid_at'])
            ->withQueryString();
        $lines = DB::table('order_lines')->whereIn('order_id', collect($page->items())->pluck('id'))->orderBy('id')
            ->get(['order_id', 'label'])->groupBy('order_id');
        $page->through(fn (Order $order) => [
                'id' => $order->id, 'status' => $order->status, 'total_toman' => $order->total_toman,
                'payment' => self::payment($order),
                'created_at' => $order->created_at, 'tracking_code' => $order->tracking_code,
                // The "did it arrive?" question is open until it is answered (F-309).
                'delivery_question' => $order->status === 'shipped' && $order->delivery_asked_at !== null && $order->delivery_answer === null,
                // "Contact details missing" and its button, for an order with a design pack (F-284).
                'design_stage' => $order->design_stage,
                // Only orders placed through checkout have a page of their own.
                'detail' => $order->quote !== null,
                'images' => ($lines[$order->id] ?? collect())->take(4)->map(function ($line) use ($locale) {
                    $label = json_decode($line->label, true);

                    return ['url' => $label['image'] ?? null, 'name' => ($label[$locale] ?? $label['fa'])['name'] ?? ''];
                })->values(),
            ]);

        return $this->panelPage($page)->header('Cache-Control', 'private, no-store');
    }

    /** Where the money of an order stands, next to where the order itself stands (F-299). */
    private static function payment(Order $order): string
    {
        return match ($order->status) {
            'pending_payment', 'cancelled' => 'unpaid',
            'checking_payment' => 'checking',
            'finance_review' => 'review',
            'refund_due', 'refunded' => $order->status,
            default => 'paid',
        };
    }
}
