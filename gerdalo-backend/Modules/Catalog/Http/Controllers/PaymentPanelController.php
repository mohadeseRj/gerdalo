<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\Payment\Gateways;
use Modules\Catalog\Services\Payment\Payments;
use Modules\Log\Services\LogService;

/** Payments and gateways in the panel (F-390, F-420). There is no way to approve a payment by hand. */
final class PaymentPanelController
{
    private const FILTERS = [
        'all' => null,
        'unknown' => ['checking_payment'],
        'finance' => ['finance_review'],
        'refund' => ['refund_due'],
    ];

    public function __construct(private readonly Payments $payments, private readonly Gateways $gateways) {}

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'filter' => ['sometimes', Rule::in(array_keys(self::FILTERS))],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $statuses = self::FILTERS[$data['filter'] ?? 'all'];
        $page = DB::table('payment_attempts as a')->join('orders as o', 'o.id', 'a.order_id')->join('users as u', 'u.id', 'o.user_id')
            ->when($statuses, fn ($q) => $q->whereIn('o.status', $statuses))
            ->orderByDesc('a.id')
            ->paginate(20, ['a.*', 'o.status as order_status', 'u.first_name', 'u.last_name']);
        $time = fn (?string $value) => $value ? Carbon::parse($value, config('app.timezone'))->toIso8601ZuluString() : null;
        $names = [];
        foreach ($this->gateways->all() as $row) $names[$row->key] = $this->gateways->driver($row->key)->name('fa');

        return response()->json([
            'data' => collect($page->items())->map(fn ($row) => [
                'id' => $row->id, 'order' => $row->order_id, 'order_status' => $row->order_status,
                'buyer' => trim($row->first_name.' '.$row->last_name), 'amount' => (int) $row->amount_toman,
                'gateway' => $names[$row->gateway] ?? $row->gateway, 'reference' => $row->gateway_ref,
                'tracking' => $row->tracking_code, 'result' => $row->status, 'error' => $row->error,
                'reported_amount' => $row->reported_amount === null ? null : (int) $row->reported_amount,
                'reported_unit' => $row->reported_unit, 'duplicate' => (bool) $row->duplicate,
                'created_at' => $time($row->created_at), 'result_at' => $time($row->result_at),
            ]),
            'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(),
            'can' => [
                'inquire' => $request->user()->can('panel.payments.update'),
                'refund' => $request->user()->can('panel.payments.approve'),
            ],
            'warnings' => collect($this->gateways->all())->where('failures', '>=', Gateways::WARN_AFTER)->map(fn ($row) => [
                'gateway' => $names[$row->key], 'count' => (int) $row->failures, 'error' => $row->last_error,
                'at' => $time($row->last_error_at),
            ])->values(),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function inquire(Request $request, int $attempt): JsonResponse
    {
        $row = DB::table('payment_attempts')->find($attempt);
        abort_unless($row, 404);
        $this->payments->resolve($attempt);
        $after = DB::table('payment_attempts')->find($attempt);
        $order = DB::table('orders')->where('id', $row->order_id)->value('status');
        LogService::audit($request->user(), 'payments', 'payment.inquired',
            ['from' => $row->status, 'to' => $after->status], 'order', $row->order_id);

        return response()->json(['result' => $after->status, 'order_status' => $order]);
    }

    public function refund(Request $request, int $order): JsonResponse
    {
        $updated = $this->payments->refund($order);
        LogService::audit($request->user(), 'payments', 'payment.refund_due', ['to' => $updated->status], 'order', $order);

        return response()->json(['order_status' => $updated->status]);
    }

    public function gateways(Request $request): JsonResponse
    {
        return response()->json([
            'gateways' => array_map(fn ($row) => [
                'key' => $row->key, 'name' => $this->gateways->driver($row->key)->name('fa'), 'is_active' => (bool) $row->is_active,
            ], $this->gateways->all()),
            'editable' => $request->user()->can('settings.update'),
        ])->header('Cache-Control', 'private, no-store');
    }

    /** The order of the list is the order buyers see; one gateway always stays active. */
    public function saveGateways(Request $request): JsonResponse
    {
        $known = array_column($this->gateways->all(), 'key');
        $data = $request->validate([
            'gateways' => 'required|array|list|size:'.count($known),
            'gateways.*.key' => ['required', 'distinct', Rule::in($known)],
            'gateways.*.is_active' => 'required|boolean',
        ]);
        if (!in_array(true, array_map(fn ($row) => (bool) $row['is_active'], $data['gateways']), true)) {
            throw ValidationException::withMessages(['gateways' => 'دست‌کم یک درگاه باید فعال باشد.']);
        }
        DB::transaction(function () use ($request, $data) {
            $old = DB::table('payment_gateways')->orderBy('position')->lockForUpdate()->get(['key', 'is_active'])->all();
            foreach ($data['gateways'] as $position => $row) {
                DB::table('payment_gateways')->where('key', $row['key'])->update(['is_active' => (bool) $row['is_active'], 'position' => $position + 1]);
            }
            LogService::audit($request->user(), 'settings', 'payment_gateways.updated', ['from' => $old, 'to' => $data['gateways']]);
        });

        return $this->gateways($request);
    }
}
