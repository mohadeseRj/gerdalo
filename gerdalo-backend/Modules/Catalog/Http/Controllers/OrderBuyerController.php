<?php

namespace Modules\Catalog\Http\Controllers;

use App\Support\RequestOnce;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\CartOwner;
use Modules\Catalog\Services\EditorProjects;
use Modules\Catalog\Services\Orders\DesignJobs;
use Modules\Catalog\Services\Orders\DesignRequests;
use Modules\Catalog\Services\Orders\OrderArtwork;
use Modules\Catalog\Services\Orders\OrderConflict;
use Modules\Catalog\Services\Orders\OrderMoney;
use Modules\Catalog\Services\Orders\OrderReorder;
use Modules\Catalog\Services\Orders\OrderRevision;
use Modules\Catalog\Services\Orders\OrderWorkflow;
use Modules\Catalog\Services\Payment\Gateways;
use Modules\Catalog\Services\Payment\Payments;
use Modules\Catalog\Services\Watermark;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;

/** One order as its buyer sees it, and what the buyer can do with it (F-303 to F-314). */
final class OrderBuyerController
{
    /** States in which "order again" is offered. */
    private const ENDED = ['delivered', 'cancelled', 'refund_due', 'refunded'];

    public function __construct(private readonly OrderWorkflow $orders, private readonly Gateways $gateways) {}

    public function show(Request $request, OrderArtwork $artwork): JsonResponse
    {
        $order = $this->find($request);
        $locale = app()->getLocale() === 'en' ? 'en' : 'fa';
        if (in_array($order->status, OrderWorkflow::STATUSES, true)) rescue(fn () => $artwork->freeze($order->id));
        $snapshot = $order->snapshot;
        $delivery = $snapshot['delivery'];
        $lines = DB::table('order_lines')->where('order_id', $order->id)->orderBy('id')->get();
        $events = DB::table('order_events')->where('order_id', $order->id)->orderBy('id')->get(['type', 'to_status', 'created_at']);
        // The last time the order entered a status, so a step taken back shows its latest day.
        $reached = fn (string $status) => $this->time($events->where('to_status', $status)->last()?->created_at);
        $paid = OrderMoney::paid($order);
        $pack = OrderMoney::hasPack($order->id);
        $cancel = null;
        if ($order->status === 'pending_payment') $cancel = ['paid' => 0, 'fee' => 0, 'refund' => 0];
        elseif (in_array($order->status, OrderWorkflow::CANCELLABLE, true) && !$pack) {
            $fee = OrderMoney::fee($paid);
            $cancel = ['paid' => $paid, 'fee' => $fee, 'refund' => $paid - $fee];
        }
        $waiting = in_array($order->status, ['paid', 'processing', 'needs_revision', 'preparing'], true);
        $gateways = [];

        return $this->private([
            'id' => $order->id, 'status' => $order->status, 'total' => (int) $order->total_toman,
            'created_at' => $this->time($order->created_at),
            'steps' => $order->paid_at ? [
                ['key' => 'paid', 'at' => $this->time($order->paid_at)],
                ['key' => 'processing', 'at' => $reached('processing')],
                ['key' => 'preparing', 'at' => $reached('preparing')],
                ['key' => 'shipped', 'at' => $this->time($order->shipped_at)],
                ['key' => 'delivered', 'at' => $this->time($order->delivered_at)],
            ] : [],
            'revision' => $order->status === 'needs_revision' ? [
                'reason' => $order->revision_reason,
                'deadline' => $order->revision_asked_at ? $this->time(Carbon::parse($order->revision_asked_at, config('app.timezone'))
                    ->addDays((int) \App\Services\MarketplaceSettings::read()['values']['revision_days'])) : null,
            ] : null,
            'delivery' => [
                'kind' => $delivery['kind'], 'name' => $delivery['name'][$locale], 'from' => $delivery['from'], 'to' => $delivery['to'],
                'date' => $delivery['date'], 'slot' => $delivery['slot'],
                // The paid courier time was full: a new one is still to be agreed, or has been.
                'slot_full' => $waiting && $order->problem === 'slot',
                'rescheduled' => $events->contains('type', 'reschedule'),
            ],
            'tracking' => $order->tracking_code,
            'delivery_question' => $order->status === 'shipped' && $order->delivery_asked_at !== null && $order->delivery_answer === null,
            'not_received' => $order->status === 'shipped' && $order->delivery_answer === 'no',
            'lines' => $lines->map(function ($line) use ($locale) {
                $label = json_decode($line->label, true);

                return ($label[$locale] ?? $label['fa']) + [
                    'id' => $line->id, 'image' => $label['image'] ?? null, 'quantity' => (int) $line->quantity,
                    'unit' => (int) $line->unit_toman, 'original' => (int) $line->original_toman, 'total' => (int) $line->total_toman,
                    'project' => $line->project_id,
                    // The buyer's own design, or the approved one made for them.
                    'previews' => $this->previews($line),
                ];
            }),
            'recipient' => $snapshot['recipient'],
            'address' => [
                'province' => $snapshot['address']['province'] ?? null, 'city' => $snapshot['address']['city'] ?? null,
                'line' => $snapshot['address']['address_line'] ?? null, 'postal_code' => $snapshot['address']['postal_code'] ?? null,
                'plate' => $snapshot['address']['plate'] ?? null, 'unit' => $snapshot['address']['unit'] ?? null,
            ],
            'amounts' => $order->amounts + ['code' => $snapshot['code']['code'] ?? null],
            'payments' => DB::table('payment_attempts')->where('order_id', $order->id)->orderBy('id')->get()
                ->map(fn ($attempt) => $this->attempt($attempt, $locale, $gateways)),
            'cancel' => $cancel,
            'refund' => OrderMoney::refund($order),
            'pack' => $pack,
            'design' => DesignRequests::present($order),
            'packs' => array_map(fn ($item) => ['name' => $item['name'][$locale], 'price' => $item['price'],
                'urgent_fee' => $item['urgent_fee']], $snapshot['packs'] ?? []),
            'can_reorder' => in_array($order->status, self::ENDED, true),
            // Something of this order still has no review (F-305).
            'can_review' => $order->delivered_at !== null && $this->unreviewed($order, $lines),
        ]);
    }

    private function unreviewed(Order $order, $lines): bool
    {
        $models = DB::table('catalog_variants')->whereIn('id', $lines->pluck('source_variant_id'))->pluck('product_model_id', 'id');
        $done = DB::table('catalog_reviews')->where('user_id', $order->user_id)->get(['subject_type', 'subject_id'])
            ->mapWithKeys(fn ($row) => [$row->subject_type.':'.$row->subject_id => true]);

        return $lines->contains(fn ($line) => !$done->has($line->product_id
            ? 'ready:'.$line->product_id : 'raw:'.($models[$line->source_variant_id] ?? 0)));
    }

    public function preview(Request $request)
    {
        $order = $this->find($request);
        $line = DB::table('order_lines')->where('order_id', $order->id)->where('id', (int) $request->route('line'))
            ->where(fn ($q) => $q->whereNotNull('project_id')->orWhereNotNull('pack_id')->orWhereNotNull('design_version_id'))->first();
        abort_unless($line && $line->print_files, 404);
        $page = collect(json_decode($line->print_files, true))->firstWhere('page', (int) $request->route('page'));
        abort_unless($page && EditorProjects::disk()->exists($page['preview']), 404);
        $image = imagecreatefromstring(EditorProjects::disk()->get($page['preview']));
        // Gallery art belongs to its designer; the buyer sees it marked, as before paying.
        if (collect(json_decode($line->design ?? 'null', true)['pages'] ?? [])->flatten(1)->pluck('design')->filter()->isNotEmpty()) {
            Watermark::apply($image);
        }
        imagesavealpha($image, true);
        ob_start();
        imagepng($image);

        return response(ob_get_clean(), 200, ['Content-Type' => 'image/png', 'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff']);
    }

    /** Orders with a design pack, under their own order number (F-315). */
    public function designRequests(Request $request): JsonResponse
    {
        $request->validate(['page' => 'sometimes|integer|min:1']);
        $locale = app()->getLocale() === 'en' ? 'en' : 'fa';
        $page = Order::where('user_id', $request->user()->id)->whereNotNull('design_stage')->latest('id')->paginate(12);
        $lines = DB::table('order_lines')->whereIn('order_id', collect($page->items())->pluck('id'))->whereNotNull('pack_id')
            ->orderBy('id')->get(['id', 'order_id', 'label', 'quantity', 'project_id', 'pack_id', 'design_version_id', 'print_files'])->groupBy('order_id');

        return $this->private([
            'data' => collect($page->items())->map(fn (Order $order) => [
                'id' => $order->id, 'status' => $order->status, 'total' => (int) $order->total_toman,
                'created_at' => $this->time($order->created_at), 'urgent' => (bool) $order->urgent,
                'design' => DesignRequests::present($order),
                'packs' => array_map(fn ($pack) => $pack['name'][$locale], $order->snapshot['packs'] ?? []),
                'items' => ($lines[$order->id] ?? collect())->map(function ($line) use ($locale) {
                    $label = json_decode($line->label, true);

                    return ['name' => ($label[$locale] ?? $label['fa'])['name'] ?? '', 'image' => $label['image'] ?? null,
                        'quantity' => (int) $line->quantity, 'line' => $line->id, 'previews' => $this->previews($line)];
                })->values(),
            ]),
            'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(),
        ]);
    }

    /** Designs made for this buyer, ready to be ordered again (F-291, F-315). Only the buyer sees them. */
    public function privateProducts(Request $request): JsonResponse
    {
        $locale = app()->getLocale() === 'en' ? 'en' : 'fa';
        $jobs = $this->approvedJobs($request->user()->id)->orderByDesc('j.id')->limit(100)->get(['j.id', 'j.order_id', 'j.pack_key', 'j.buyer_name']);

        return $this->private(['data' => $jobs->map(function ($job) use ($locale) {
            $lines = collect(DesignJobs::packLines($job->order_id)[$job->pack_key] ?? []);
            $text = function (object $line) use ($locale) {
                $label = json_decode($line->label, true);

                return $label[$locale] ?? $label['fa'];
            };

            return [
                'id' => $job->id, 'order' => $job->order_id,
                'name' => $job->buyer_name ?? ($lines->first() ? $text($lines->first())['name'] : ''),
                'product' => $lines->first() ? $text($lines->first())['name'] : '',
                'line' => $lines->first()?->id, 'previews' => $lines->first() ? $this->previews($lines->first()) : [],
                'variants' => $lines->unique('variant_id')->values()->map(fn ($line) => [
                    'id' => (int) $line->variant_id, 'color' => $text($line)['color'] ?? null, 'size' => $text($line)['size'] ?? null,
                ]),
            ];
        })->values()]);
    }

    /** The same product with the same design at today's price; no design fee again (F-293). */
    public function orderPrivate(Request $request, Cart $cart): JsonResponse
    {
        $variant = (int) $request->validate(['variant_id' => 'required|integer'])['variant_id'];
        $job = $this->approvedJobs($request->user()->id)->where('j.id', (int) $request->route('job'))
            ->first(['j.order_id', 'j.pack_key', 'j.approved_version_id']);
        abort_unless($job, 404);
        $line = collect(DesignJobs::packLines($job->order_id)[$job->pack_key] ?? [])->firstWhere('variant_id', $variant);
        abort_unless($line, 404);
        $line->design_version_id = $job->approved_version_id;
        $cart->sweep();

        return $this->answer(fn () => RequestOnce::run($request, function () use ($request, $cart, $line) {
            $reason = $cart->again(CartOwner::user($request->user()->id), $line, app()->getLocale() === 'en' ? 'en' : 'fa');
            if ($reason !== null) throw new CartError($reason);

            return ['added' => 1];
        }));
    }

    private function approvedJobs(int $buyer): \Illuminate\Database\Query\Builder
    {
        return DB::table('design_jobs as j')->join('orders as o', 'o.id', 'j.order_id')->where('o.user_id', $buyer)
            ->where('j.state', 'approved')->whereIn('o.status', OrderWorkflow::STATUSES);
    }

    private function previews(object $line): array
    {
        if (!$line->project_id && !$line->pack_id && !$line->design_version_id) return [];

        return collect(json_decode($line->print_files ?? '[]', true))
            ->map(fn ($page) => ['page' => $page['page'], 'name' => $page['name']])->values()->all();
    }

    /** "Save contact details" after paying for a pack (F-281 to F-283); nothing is paid again. */
    public function designContact(Request $request, DesignRequests $requests): JsonResponse
    {
        $request->merge(['phone' => DesignRequests::mobile((string) $request->input('phone'))]);
        $data = $request->validate([
            'phone' => ['required', 'regex:/^09\d{9}$/'],
            'messenger' => ['required', Rule::in(DesignRequests::MESSENGERS)],
            'handle' => 'required|string|max:100',
        ]);

        return $this->answer(function () use ($request, $requests, $data) {
            $order = $requests->submit((int) $request->route('order'), $request->user(), $data);

            return ['design' => DesignRequests::present($order)];
        });
    }

    /** Every try to pay, newest first (F-306). */
    public function payments(Request $request): JsonResponse
    {
        $request->validate(['page' => 'sometimes|integer|min:1']);
        $locale = app()->getLocale() === 'en' ? 'en' : 'fa';
        $page = DB::table('payment_attempts as a')->join('orders as o', 'o.id', 'a.order_id')
            ->where('o.user_id', $request->user()->id)->orderByDesc('a.id')->paginate(12, ['a.*']);
        $gateways = [];

        return $this->private([
            'data' => collect($page->items())->map(fn ($attempt) => $this->attempt($attempt, $locale, $gateways) + ['order' => $attempt->order_id]),
            'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(),
        ]);
    }

    public function cancel(Request $request, Payments $payments): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', Rule::in(array_keys(OrderWorkflow::CANCEL_REASONS))],
            'note' => 'nullable|required_if:reason,other|string|max:500',
            'fee' => 'required|integer|min:0',
        ]);
        $order = $this->find($request);
        $reason = OrderWorkflow::CANCEL_REASONS[$data['reason']].(($data['note'] ?? null) ? ': '.$data['note'] : '');

        return $this->answer(function () use ($request, $order, $payments, $data, $reason) {
            // Nothing was paid yet: the order is simply given up, unless the bank has not answered.
            if ($order->status === 'pending_payment') {
                $payments->cancel($request->user(), $order->id);
                Order::whereKey($order->id)->where('status', 'cancelled')->update(['cancel_reason' => $reason]);

                return ['status' => Order::whereKey($order->id)->value('status')];
            }

            return ['status' => $this->orders->cancel($order->id, $request->user(), $reason, (int) $data['fee'])->status];
        });
    }

    public function delivery(Request $request): JsonResponse
    {
        $data = $request->validate(['received' => 'required|boolean']);

        return $this->answer(fn () => ['status' => $this->orders->received(
            (int) $request->route('order'), $request->user(), (bool) $data['received'])->status]);
    }

    public function revision(Request $request, OrderRevision $revision): JsonResponse
    {
        return $this->answer(fn () => ['status' => $revision->submit((int) $request->route('order'), $request->user())->status]);
    }

    public function reorder(Request $request, OrderReorder $reorder, Cart $cart): JsonResponse
    {
        $order = $this->find($request);
        $locale = app()->getLocale() === 'en' ? 'en' : 'fa';
        $cart->sweep();

        return $this->answer(fn () => RequestOnce::run($request, function () use ($order, $request, $reorder, $locale) {
            if (!in_array($order->status, self::ENDED, true)) throw new OrderConflict($order->status);

            return $reorder->toCart($order, $request->user(), $locale);
        }));
    }

    /** Somebody else's order does not exist for this buyer. */
    private function find(Request $request): Order
    {
        /** @var User $user */
        $user = $request->user();

        return Order::where('user_id', $user->id)->whereNotNull('quote')->findOrFail((int) $request->route('order'));
    }

    private function attempt(object $attempt, string $locale, array &$gateways): array
    {
        $gateways[$attempt->gateway] ??= $this->gateways->driver($attempt->gateway)?->name($locale) ?? $attempt->gateway;

        return [
            'id' => $attempt->id, 'gateway' => $gateways[$attempt->gateway], 'amount' => (int) $attempt->amount_toman,
            'result' => $attempt->status, 'reference' => $attempt->gateway_ref, 'tracking' => $attempt->tracking_code,
            'at' => $this->time($attempt->result_at ?? $attempt->created_at),
        ];
    }

    private function time(mixed $value): ?string
    {
        return $value ? Carbon::parse($value, config('app.timezone'))->toIso8601ZuluString() : null;
    }

    private function private(array $data, int $status = 200): JsonResponse
    {
        return response()->json($data, $status)->header('Cache-Control', 'private, no-store');
    }

    private function answer(\Closure $action): JsonResponse
    {
        try {
            return $this->private($action());
        } catch (OrderConflict $conflict) {
            return $this->private(['code' => 'order_changed', 'status' => $conflict->status], 409);
        } catch (CartError $error) {
            return $this->private(['code' => $error->reason] + $error->data, $error->status);
        }
    }
}
