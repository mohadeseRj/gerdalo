<?php

namespace Modules\Catalog\Http\Controllers;

use Brick\Math\BigRational;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\EditorProjects;
use Modules\Catalog\Services\Orders\DesignJobs;
use Modules\Catalog\Services\Orders\DesignRequests;
use Modules\Catalog\Services\Orders\ManualOrders;
use Modules\Catalog\Services\Orders\OrderArtwork;
use Modules\Catalog\Services\Orders\OrderConflict;
use Modules\Catalog\Services\Orders\OrderMoney;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Catalog\Services\Orders\OrderWorkflow;
use Modules\Catalog\Services\Orders\PrintBrief;
use Modules\Catalog\Services\Shipping;
use Modules\Log\Services\LogService;
use Modules\Users\Models\Order;

/** Orders, print briefs and print shops in the panel (F-376 to F-386). */
final class OrderPanelController
{
    /** Unpaid states are listed too, so a number a customer reads out is found. */
    private const LISTED = [
        'pending_payment', 'checking_payment', 'finance_review', 'paid', 'processing', 'needs_revision',
        'preparing', 'shipped', 'delivered', 'cancelled', 'refund_due', 'refunded',
    ];

    /** Paid and not yet sent: the states a promised day can still be missed in. */
    private const WAITING = ['paid', 'processing', 'needs_revision', 'preparing'];

    /** A brief exists only for an approved order. */
    private const APPROVED = ['preparing', 'shipped', 'delivered'];

    public function __construct(
        private readonly OrderWorkflow $orders,
        private readonly PrintBrief $briefs,
        private readonly OrderArtwork $artwork,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'status' => ['sometimes', Rule::in(self::LISTED)],
            'type' => ['sometimes', Rule::in(['ready', 'custom', 'plain', 'pack'])],
            'from' => 'sometimes|date_format:Y-m-d',
            'to' => 'sometimes|date_format:Y-m-d',
            'urgent' => 'sometimes|boolean',
            'late' => 'sometimes|boolean',
            'slot' => 'sometimes|boolean',
            'follow_up' => 'sometimes|boolean',
            'number' => 'sometimes|integer|min:1',
            'page' => 'sometimes|integer|min:1',
        ]);
        $today = CarbonImmutable::now('Asia/Tehran')->toDateString();
        $day = fn (string $date) => CarbonImmutable::parse($date, 'Asia/Tehran');
        $lines = fn (Builder $query) => $query->selectRaw('1')->from('order_lines')->whereColumn('order_id', 'orders.id');
        $query = DB::table('orders')->join('users', 'users.id', 'orders.user_id')
            ->leftJoin('printers', 'printers.id', 'orders.printer_id')->whereNotNull('orders.quote')
            ->when($data['status'] ?? null, fn ($q, $status) => $q->where('orders.status', $status))
            ->when($data['number'] ?? null, fn ($q, $number) => $q->where('orders.id', $number))
            // Days are days in Tehran; stored times are in the application's zone.
            ->when($data['from'] ?? null, fn ($q, $from) => $q->where('orders.created_at', '>=', $day($from)->setTimezone(config('app.timezone'))))
            ->when($data['to'] ?? null, fn ($q, $to) => $q->where('orders.created_at', '<', $day($to)->addDay()->setTimezone(config('app.timezone'))))
            ->when($data['type'] ?? null, fn ($q, $type) => $q->whereExists(fn ($inner) => match ($type) {
                'ready' => $lines($inner)->whereNotNull('product_id'),
                'custom' => $lines($inner)->whereNotNull('project_id'),
                'plain' => $lines($inner)->whereNull('product_id')->whereNull('project_id')->whereNull('pack_id'),
                'pack' => $lines($inner)->whereNotNull('pack_id'),
            }))
            ->when($data['urgent'] ?? false, fn ($q) => $q->where('orders.urgent', true))
            ->when($data['late'] ?? false, fn ($q) => $q->whereIn('orders.status', self::WAITING)->where('orders.due_date', '<', $today))
            ->when($data['slot'] ?? false, fn ($q) => $q->where('orders.problem', 'slot')->whereIn('orders.status', self::WAITING))
            ->when($data['follow_up'] ?? false, fn ($q) => $q->where('orders.follow_up', 'open'));
        $page = $query->orderByDesc('orders.id')->paginate(20, ['orders.*', 'users.first_name', 'users.last_name', 'printers.name as printer']);
        $labels = DB::table('order_lines')->whereIn('order_id', collect($page->items())->pluck('id'))->orderBy('id')
            ->get(['order_id', 'label', 'quantity'])->groupBy('order_id');

        return response()->json([
            'data' => collect($page->items())->map(fn ($row) => [
                'id' => $row->id, 'status' => $row->status, 'total' => (int) $row->total_toman,
                'buyer' => trim($row->first_name.' '.$row->last_name), 'created_at' => $this->time($row->created_at),
                'images' => ($labels[$row->id] ?? collect())->take(3)->map(fn ($line) => [
                    'url' => json_decode($line->label, true)['image'] ?? null,
                    'name' => json_decode($line->label, true)['fa']['name'] ?? '', 'quantity' => (int) $line->quantity,
                ])->values(),
                'urgent' => (bool) $row->urgent,
                'design_stage' => $row->design_stage,
                'manual' => (bool) $row->manual,
                'late' => in_array($row->status, self::WAITING, true) && $row->due_date && substr($row->due_date, 0, 10) < $today,
                'slot_full' => $row->problem === 'slot' && in_array($row->status, self::WAITING, true),
                'follow_up' => $row->follow_up === 'open', 'printer' => $row->printer, 'tracking' => $row->tracking_code,
            ]),
            'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total(),
            // Always visible, whatever the list is filtered to.
            'attention' => [
                'slot' => DB::table('orders')->where('problem', 'slot')->whereIn('status', self::WAITING)->count(),
                'follow_up' => DB::table('orders')->where('follow_up', 'open')->count(),
                'review' => DB::table('orders')->where('status', 'paid')->whereNotNull('quote')->count(),
            ],
            'can' => $this->can($request),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request, int $order, Shipping $shipping): JsonResponse
    {
        $row = $this->find($order);
        if (in_array($row->status, OrderWorkflow::STATUSES, true)) rescue(fn () => $this->artwork->freeze($row->id));
        $snapshot = $row->snapshot;
        $delivery = $snapshot['delivery'];
        $lines = DB::table('order_lines')->where('order_id', $row->id)->orderBy('id')->get();
        $buyer = DB::table('users')->where('id', $row->user_id)->first(['id', 'first_name', 'last_name', 'phone']);
        $models = DB::table('catalog_variants as v')->join('product_models as m', 'm.id', 'v.product_model_id')
            ->whereIn('v.id', $lines->pluck('source_variant_id'))->pluck('m.id', 'v.id');
        $printers = DB::table('printers')->where(fn ($q) => $q->where('is_active', true)->orWhere('id', $row->printer_id))
            ->orderBy('name')->get();
        $names = DB::table('product_models')->whereIn('id', $printers->flatMap(fn ($printer) => json_decode($printer->models, true))->merge($models->values()))
            ->pluck('name', 'id');

        // Net shares of each part before the product discount, which is its own row (D-19).
        $net = array_fill_keys(['production', 'design', 'platform', 'packaging', 'variable'], BigRational::of(0));
        foreach ($lines as $line) {
            foreach (json_decode($line->pricing, true)['exact'] as $key => $value) {
                $net[$key] = $net[$key]->plus(BigRational::of($value)->multipliedBy($line->quantity));
            }
        }

        return response()->json([
            'id' => $row->id, 'status' => $row->status, 'total' => (int) $row->total_toman,
            'created_at' => $this->time($row->created_at), 'paid_at' => $this->time($row->paid_at),
            'revision_reason' => $row->revision_reason, 'tracking' => $row->tracking_code,
            'shipped_at' => $this->time($row->shipped_at), 'delivered_at' => $this->time($row->delivered_at),
            'follow_up' => $row->follow_up === 'open', 'delivery_answer' => $row->delivery_answer,
            'manual' => $row->manual,
            // Shown again for sending; opening or copying it never moves the deadline (F-380).
            'link' => $row->manual && $row->status === 'pending_payment' && $row->reserved_until?->isFuture()
                && $request->user()->can('panel.orders.create')
                ? ['url' => ManualOrders::link($row), 'expires_at' => $row->reserved_until->toIso8601ZuluString()] : null,
            'slot_full' => $row->problem === 'slot' && in_array($row->status, self::WAITING, true),
            'has_design' => $lines->contains(fn ($line) => $line->project_id !== null),
            'urgent' => (bool) $row->urgent,
            // The design step of a pack, with how to reach the buyer; printing waits for its approval.
            'design' => ($design = DesignRequests::present($row)) || OrderMoney::hasPack($row->id) ? [
                'stage' => $design['stage'] ?? null, 'contact' => $design['contact'] ?? null,
                'waits' => DesignJobs::waits($row->id),
                'packs' => array_map(fn ($pack) => ['name' => $pack['name']['fa'], 'price' => $pack['price'],
                    'urgent_fee' => $pack['urgent_fee']], $snapshot['packs'] ?? []),
            ] : null,
            'lines' => $lines->map(fn ($line) => [
                'id' => $line->id, 'label' => json_decode($line->label, true)['fa'], 'image' => json_decode($line->label, true)['image'] ?? null,
                'quantity' => (int) $line->quantity, 'unit' => (int) $line->unit_toman, 'original' => (int) $line->original_toman,
                'total' => (int) $line->total_toman,
                'kind' => $line->pack_id ? 'pack' : ($line->project_id ? 'custom' : ($line->product_id ? 'ready' : 'plain')),
                'model' => $models[$line->source_variant_id] ?? null, 'model_name' => $names[$models[$line->source_variant_id] ?? 0] ?? null,
                // Null means the files could not be copied yet; an empty list means nothing is printed.
                'pages' => $line->print_files === null ? null : collect(json_decode($line->print_files, true))->map(fn ($page) => [
                    'page' => $page['page'], 'name' => $page['name'], 'width_cm' => $page['width_cm'], 'height_cm' => $page['height_cm'],
                ]),
            ]),
            'buyer' => ['id' => $buyer->id, 'name' => trim($buyer->first_name.' '.$buyer->last_name), 'phone' => $buyer->phone],
            'recipient' => $snapshot['recipient'],
            'address' => [
                'province' => $snapshot['address']['province']['name'] ?? null, 'city' => $snapshot['address']['city']['name'] ?? null,
                'address_line' => $snapshot['address']['address_line'] ?? null, 'postal_code' => $snapshot['address']['postal_code'] ?? null,
                'plate' => $snapshot['address']['plate'] ?? null, 'unit' => $snapshot['address']['unit'] ?? null,
            ],
            'delivery' => [
                'kind' => $delivery['kind'], 'name' => $delivery['name']['fa'], 'from' => $delivery['from'], 'to' => $delivery['to'],
                'date' => $delivery['date'], 'slot' => $delivery['slot'],
                'days' => $delivery['kind'] === 'courier' && in_array($row->status, self::WAITING, true)
                    ? $shipping->openDays($delivery['method_id'], $row->user_id) : [],
            ],
            'amounts' => $row->amounts + ['code' => $snapshot['code']['code'] ?? null],
            'net' => array_map(fn (BigRational $value) => $value->toScale(0, RoundingMode::HalfUp)->toInt(), $net),
            'payments' => DB::table('payment_attempts')->where('order_id', $row->id)->orderBy('id')->get()->map(fn ($attempt) => [
                'id' => $attempt->id, 'gateway' => $attempt->gateway, 'amount' => (int) $attempt->amount_toman, 'result' => $attempt->status,
                'tracking' => $attempt->tracking_code, 'reference' => $attempt->gateway_ref, 'duplicate' => (bool) $attempt->duplicate,
                'at' => $this->time($attempt->result_at ?? $attempt->created_at),
            ]),
            'refund' => ($refund = OrderMoney::refund($row)) ? $refund + ['note' => $row->refund_note] : null,
            'cancel_reason' => $row->cancel_reason,
            'cancellable' => in_array($row->status, OrderWorkflow::TEAM_CANCELLABLE, true)
                && (!OrderMoney::hasPack($row->id) || $request->user()->hasRole(PermissionCatalog::SUPER_ADMIN_ROLE)),
            'events' => DB::table('order_events')->where('order_id', $row->id)->orderByDesc('id')->get()->map(fn ($event) => [
                'id' => $event->id, 'type' => $event->type, 'actor' => $event->actor_name, 'from' => $event->from_status,
                'to' => $event->to_status, 'body' => $event->body, 'at' => $this->time($event->created_at),
            ]),
            'printer_id' => $row->printer_id,
            'printers' => $printers->map(fn ($printer) => [
                'id' => $printer->id, 'name' => $printer->name, 'phone' => $printer->phone,
                'products' => collect(json_decode($printer->models, true))->map(fn ($id) => $names[$id] ?? null)->filter()->values(),
                'covers' => $models->values()->diff(json_decode($printer->models, true))->isEmpty(),
            ]),
            'brief' => ['built_at' => $this->time($row->brief_built_at), 'error' => $row->brief_error,
                'available' => in_array($row->status, self::APPROVED, true)],
            'can' => $this->can($request),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function act(Request $request, int $order): JsonResponse
    {
        $data = $request->validate([
            'action' => ['required', Rule::in(['start', 'approve', 'revise', 'ship', 'deliver', 'back'])],
            'from' => ['required', Rule::in(self::LISTED)],
            'reason' => 'nullable|string|max:500',
            'tracking' => 'nullable|string|max:100',
        ]);
        $this->allow($request, $data['action']);

        return $this->guard(function () use ($request, $order, $data) {
            $updated = $this->orders->act($order, $data['action'], $data['from'], $request->user(), $data);
            // The approval stands even when the brief fails; "build again" is offered (F-425).
            $brief = $data['action'] === 'approve' ? $this->briefs->build($order) : null;

            return ['status' => $updated->status, 'brief' => $brief];
        });
    }

    /** The team stops an order; the reason is kept with it (F-310, F-391). */
    public function cancel(Request $request, int $order): JsonResponse
    {
        $data = $request->validate([
            'from' => ['required', Rule::in(self::LISTED)],
            'reason' => 'required|string|max:500',
            'restock' => 'sometimes|boolean',
        ]);
        abort_if(OrderMoney::hasPack($order) && !$request->user()->hasRole(PermissionCatalog::SUPER_ADMIN_ROLE), 403);

        return $this->guard(fn () => ['status' => $this->orders->cancelByTeam(
            $order, $request->user(), $data['from'], $data['reason'], (bool) ($data['restock'] ?? false))->status]);
    }

    /** Records money already sent back through the gateway or the bank (F-391). */
    public function refund(Request $request, int $order): JsonResponse
    {
        $data = $request->validate([
            'amount' => 'required|integer|min:1',
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:'.CarbonImmutable::now('Asia/Tehran')->toDateString()],
            'reference' => 'required|string|max:100',
            'reason' => 'nullable|string|max:500',
        ]);

        return $this->guard(fn () => ['status' => $this->orders->refunded($order, $request->user(), (int) $data['amount'],
            $data['date'], $data['reference'], $data['reason'] ?? null)->status]);
    }

    /** One action on several orders; each is decided on its own and reports its own result (F-376). */
    public function bulk(Request $request): JsonResponse
    {
        $data = $request->validate([
            'action' => ['required', Rule::in(['start', 'approve', 'deliver'])],
            'orders' => 'required|array|list|min:1|max:20',
            'orders.*.id' => 'required|integer|distinct',
            'orders.*.from' => ['required', Rule::in(self::LISTED)],
        ]);
        $this->allow($request, $data['action']);

        return response()->json(['results' => array_map(fn ($row) => $this->one($row['id'], function () use ($request, $data, $row) {
            $this->orders->act($row['id'], $data['action'], $row['from'], $request->user());
            if ($data['action'] === 'approve' && !$this->briefs->build($row['id'])) return 'بریف ساخته نشد';

            return null;
        }), $data['orders'])]);
    }

    /** Tracking codes of several parcels at once; each order leaves as sent. */
    public function tracking(Request $request): JsonResponse
    {
        $data = $request->validate([
            'rows' => 'required|array|list|min:1|max:50',
            'rows.*.id' => 'required|integer|distinct',
            'rows.*.code' => 'required|string|max:100',
        ]);

        return response()->json(['results' => array_map(fn ($row) => $this->one($row['id'], function () use ($request, $row) {
            $this->orders->act($row['id'], 'ship', 'preparing', $request->user(), ['tracking' => $row['code']]);

            return null;
        }), $data['rows'])]);
    }

    public function note(Request $request, int $order): JsonResponse
    {
        $data = $request->validate(['body' => 'required|string|max:1000']);

        return $this->guard(fn () => ['status' => $this->orders->note($order, $request->user(), $data['body'])->status]);
    }

    public function followUp(Request $request, int $order): JsonResponse
    {
        $data = $request->validate(['body' => 'required|string|max:1000']);

        return $this->guard(fn () => ['status' => $this->orders->followUp($order, $request->user(), $data['body'])->status]);
    }

    public function assignPrinter(Request $request, int $order): JsonResponse
    {
        $data = $request->validate(['printer_id' => 'present|nullable|integer']);

        return $this->guard(function () use ($request, $order, $data) {
            $updated = $this->orders->printer($order, $request->user(), $data['printer_id']);
            LogService::audit($request->user(), 'orders', 'order.printer', ['printer' => $data['printer_id']], 'order', $order);

            return ['status' => $updated->status];
        });
    }

    public function address(Request $request, int $order): JsonResponse
    {
        $data = $request->validate([
            'recipient_name' => 'required|string|max:160',
            'recipient_phone' => ['required', 'string', 'regex:/^09[0-9]{9}$/'],
            'address_line' => 'required|string|max:500',
            'postal_code' => ['nullable', 'regex:/^[0-9]{10}$/'],
            'plate' => 'nullable|string|max:20',
            'unit' => 'nullable|string|max:20',
        ]);

        return $this->guard(function () use ($request, $order, $data) {
            $updated = $this->orders->address($order, $request->user(), $data);
            LogService::audit($request->user(), 'orders', 'order.address', [], 'order', $order);

            return ['status' => $updated->status];
        });
    }

    public function courier(Request $request, int $order): JsonResponse
    {
        $data = $request->validate(['date' => 'required|date_format:Y-m-d', 'slot' => 'required|string|max:20']);

        return $this->guard(function () use ($request, $order, $data) {
            $updated = $this->orders->reschedule($order, $request->user(), $data['date'], $data['slot']);
            LogService::audit($request->user(), 'orders', 'order.courier_time', $data, 'order', $order);

            return ['status' => $updated->status];
        });
    }

    public function buildBrief(Request $request, int $order): JsonResponse
    {
        $row = $this->approved($order);

        return response()->json(['built' => $this->briefs->build($row->id)]);
    }

    public function brief(int $order)
    {
        return $this->download($this->approved($order));
    }

    public function briefLink(Request $request, int $order): JsonResponse
    {
        $row = $this->approved($order);
        $this->ready($row);
        $expires = now()->addDays(7);
        // Signed without the host, so the link stays valid behind a proxy.
        $link = url(URL::temporarySignedRoute('orders.brief', $expires, ['order' => $row->id], absolute: false));
        $this->orders->note($row->id, $request->user(), 'لینک ۷ روزهٔ بریف ساخته شد.');
        LogService::audit($request->user(), 'orders', 'order.brief_link', [], 'order', $row->id);

        return response()->json(['url' => $link, 'expires_at' => $expires->toIso8601ZuluString()])
            ->header('Cache-Control', 'private, no-store');
    }

    public function sharedBrief(int $order)
    {
        return $this->download($this->approved($order));
    }

    public function picture(int $order, int $line, int $page, string $kind)
    {
        $row = DB::table('order_lines')->where('order_id', $order)->where('id', $line)->first();
        abort_unless($row && $row->print_files, 404);
        $found = collect(json_decode($row->print_files, true))->firstWhere('page', $page);
        abort_unless($found && EditorProjects::disk()->exists($found[$kind]), 404);
        $headers = ['Content-Type' => 'image/png', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff'];

        return $kind === 'file'
            ? EditorProjects::disk()->download($found[$kind], "order-$order-$line-$page.png", $headers)
            : EditorProjects::disk()->response($found[$kind], null, $headers);
    }

    public function printers(Request $request): JsonResponse
    {
        return response()->json([
            'printers' => DB::table('printers')->orderBy('name')->get()->map(fn ($row) => [
                'id' => $row->id, 'name' => $row->name, 'phone' => $row->phone, 'address' => $row->address,
                'models' => json_decode($row->models, true), 'is_active' => (bool) $row->is_active,
            ]),
            'models' => DB::table('product_models')->whereNotNull('raw_status')->where('studio_generated', false)
                ->orderBy('name')->get(['id', 'name']),
            'can' => $this->can($request),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function savePrinter(Request $request, ?int $id = null): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:160',
            'phone' => ['required', 'string', 'regex:/^[0-9+\- ]{5,20}$/'],
            'address' => 'required|string|max:500',
            'models' => 'required|array|list|min:1|max:200',
            'models.*' => ['integer', 'distinct', Rule::exists('product_models', 'id')->whereNotNull('raw_status')],
            'is_active' => 'required|boolean',
        ]);
        $values = ['models' => json_encode(array_map('intval', $data['models']))] + $data + ['updated_at' => now()];
        if ($id) {
            abort_unless(DB::table('printers')->where('id', $id)->exists(), 404);
            DB::table('printers')->where('id', $id)->update($values);
        } else {
            $id = DB::table('printers')->insertGetId($values + ['created_at' => now()]);
        }
        LogService::audit($request->user(), 'orders', 'printer.saved', ['name' => $data['name']], 'printer', $id);

        return response()->json(['id' => $id]);
    }

    private function find(int $order): Order
    {
        return Order::whereNotNull('quote')->findOrFail($order);
    }

    private function approved(int $order): Order
    {
        $row = $this->find($order);
        // The link of an order that went back or was cancelled stops working.
        abort_unless(in_array($row->status, self::APPROVED, true), 404);

        return $row;
    }

    private function ready(Order $order): void
    {
        if (!$order->getRawOriginal('brief_built_at') || !EditorProjects::disk()->exists(PrintBrief::path($order->id))) {
            throw ValidationException::withMessages(['brief' => 'بریف ساخته نشده است. «ساخت دوباره» را بزنید.']);
        }
    }

    private function download(Order $order)
    {
        $this->ready($order);

        return EditorProjects::disk()->download(PrintBrief::path($order->id), "gerdalo-brief-{$order->id}.pdf", [
            'Content-Type' => 'application/pdf', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function allow(Request $request, string $action): void
    {
        if (in_array($action, ['approve', 'revise'], true)) abort_unless($request->user()->can('panel.orders.approve'), 403);
    }

    private function can(Request $request): array
    {
        $user = $request->user();

        return ['create' => $user->can('panel.orders.create'), 'update' => $user->can('panel.orders.update'), 'approve' => $user->can('panel.orders.approve'),
            'export' => $user->can('panel.orders.export'), 'refund' => $user->can('panel.payments.approve')];
    }

    private function guard(\Closure $action): JsonResponse
    {
        try {
            return response()->json($action());
        } catch (OrderConflict $conflict) {
            // The status as it is now, so the page can show it (F-425).
            return response()->json(['code' => 'order_changed', 'status' => $conflict->status], 409);
        } catch (CartError $error) {
            return response()->json(['code' => $error->reason], $error->status);
        }
    }

    /** One row of a bulk action; a refusal of one order does not stop the others. */
    private function one(int $id, \Closure $action): array
    {
        try {
            $message = $action();

            return ['id' => $id, 'ok' => $message === null, 'message' => $message];
        } catch (OrderConflict) {
            return ['id' => $id, 'ok' => false, 'message' => 'وضعیت سفارش تغییر کرده است'];
        } catch (ValidationException $error) {
            return ['id' => $id, 'ok' => false, 'message' => collect($error->errors())->flatten()->first()];
        } catch (CartError) {
            return ['id' => $id, 'ok' => false, 'message' => 'سفارش پیدا نشد'];
        }
    }

    private function time(mixed $value): ?string
    {
        if (!$value) return null;

        return Carbon::parse($value, config('app.timezone'))->toIso8601ZuluString();
    }
}
