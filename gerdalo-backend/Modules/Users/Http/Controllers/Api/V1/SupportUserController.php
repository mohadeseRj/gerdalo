<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartOwner;
use Modules\Catalog\Services\Orders\DesignJobs;
use Modules\Log\Services\LogService;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Modules\Users\Services\Money\Ledger;
use Modules\Users\Services\Money\PhoneCode;
use Modules\Users\Services\SellerRequests;
use Modules\Users\Support\MarketplaceIdentity;
use Modules\Website\Contact\Models\Contact;

final class SupportUserController extends Controller
{
    private const FIELDS = ['id', 'identifier', 'first_name', 'last_name', 'phone', 'is_active', 'designer_status'];

    public function index(Request $request)
    {
        $filter = $request->validate(['q' => 'nullable|string|max:100', 'level' => 'nullable|in:1,2']);
        $list = User::marketplace();
        if (isset($filter['level'])) {
            $filter['level'] == 2 ? $list->where('designer_status', 'approved')
                : $list->where(fn ($q) => $q->whereNull('designer_status')->orWhere('designer_status', '!=', 'approved'));
        }
        foreach (explode(' ', \App\Support\InputText::normalize($filter['q'] ?? '')) as $word) {
            if (!$word) continue;
            $pattern = '%'.strtr($word, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $list->where(fn ($q) => $q->whereRaw("first_name LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("last_name LIKE ? ESCAPE '!'", [$pattern])->orWhereRaw("phone LIKE ? ESCAPE '!'", [$pattern]));
        }
        return $this->panelPage($list->latest('id')->paginate(20, self::FIELDS));
    }

    private function contacts(User $user)
    {
        return Contact::withTrashed()->where(function ($query) use ($user) {
            $query->where('user_id', $user->id)->orWhere(function ($old) use ($user) {
                $old->whereNull('user_id')->where(function ($match) use ($user) {
                    if ($user->phone) $match->orWhere('phone_number', $user->phone);
                    if ($user->email) $match->orWhere('email', $user->email);
                    $match->orWhereIn('order_number', Order::where('user_id', $user->id)->select('id'));
                });
            });
        });
    }

    public function show(Request $request, int $id)
    {
        $user = User::marketplace()->findOrFail($id);
        $actor = $request->user();
        $orders = Order::where('user_id', $id);
        return $this->panelData($user->only(self::FIELDS) + [
            'email' => $user->email,
            'national_id' => $actor->can('panel.identity.view') ? $user->national_id : null,
            'addresses' => $user->marketplaceAddresses()->get()->map(fn ($row) => $row->details),
            'orders' => $actor->can('panel.orders.view') ? $orders->latest('id')->get(['id', 'status', 'total_toman', 'paid_at']) : [],
            'payments' => $actor->can('panel.payments.view') ? DB::table('payment_attempts')
                ->whereIn('order_id', (clone $orders)->select('id'))->latest('id')
                ->get(['order_id', 'gateway', 'amount_toman', 'status', 'tracking_code']) : [],
            'reviews' => $actor->can('panel.reviews.view') ? DB::table('catalog_reviews')->where('user_id', $id)
                ->latest('id')->get(['id', 'body', 'status']) : [],
            'messages' => $actor->can('contact.view') ? $this->contacts($user)->whereNull('deleted_at')->latest('id')
                ->get(['id', 'body', 'order_number', 'replied_at']) : [],
            'notices' => $actor->can('panel.messages.view') ? $user->notifications()->latest()->limit(100)->get()
                ->map(fn ($row) => $row->data['body']['fa'] ?? $row->data['message'] ?? '') : [],
        ])->header('Cache-Control', 'private, no-store');
    }

    public function change(Request $request, int $id, string $action, PhoneCode $codes)
    {
        $actor = $request->user();
        $data = $request->validate([
            'reason' => [in_array($action, ['identity', 'disable', 'delete']) ? 'required' : 'nullable', 'string', 'max:500'],
            'requested' => $action === 'identity' ? 'accepted' : 'nullable',
            'verified' => in_array($action, ['mobile-code', 'mobile']) ? 'accepted' : 'nullable',
            'phone' => in_array($action, ['mobile-code', 'mobile']) ? 'required|regex:/^09[0-9]{9}$/D|unique:users,phone' : 'nullable',
            'code' => $action === 'mobile' ? 'required|string|max:12' : 'nullable',
            'first_name' => 'sometimes|required|string|max:100',
            'last_name' => 'sometimes|required|string|max:100',
            'national_id' => 'sometimes|required|string|size:10',
        ]);
        if ($action === 'mobile-code') {
            $user = User::marketplace()->findOrFail($id);
            return $this->panelData($codes->send($user, $data['phone']));
        }
        DB::transaction(function () use ($id, $data, $action, $actor, $codes) {
            $user = User::marketplace()->lockForUpdate()->findOrFail($id);
            if ($action === 'identity') {
                $fields = array_intersect_key($data, MarketplaceIdentity::RULES);
                abort_unless($fields, 422);
                if (isset($fields['national_id'])) abort_unless($actor->can('panel.identity.view'), 403);
                MarketplaceIdentity::apply($user, $fields, true);
            } elseif ($action === 'mobile') {
                $codes->confirm($user, $data['code'], $data['phone']);
                $user->phone = $data['phone'];
            } elseif ($action === 'disable' || $action === 'enable') {
                $user->is_active = $action === 'enable';
            } elseif ($action === 'delete') {
                $this->erase($user);
            }
            if ($action !== 'identity') {
                $user->session_version++;
                $user->remember_token = null;
                $user->save();
            }
            LogService::audit($actor, 'user', 'support.'.$action, ['reason' => $data['reason'] ?? null], 'user', $id);
        }, 3);
        return $this->panelData(['saved' => true]);
    }

    private function erase(User $user): void
    {
        $id = $user->id;
        $orders = Order::where('user_id', $id)->lockForUpdate()->get();
        abort_if($orders->contains(fn ($order) => !in_array($order->status, ['delivered', 'cancelled', 'refunded'])), 409, 'ابتدا سفارش‌ها را ببندید.');
        if ($user->isDesigner()) {
            Ledger::lock($id);
            $balance = Ledger::balances($id, true);
            abort_if(array_sum(array_diff_key($balance, ['paid' => true])) || DesignJobs::openFor($id)->exists()
                || DB::table('designer_earnings')->where('designer_id', $id)->whereIn('order_id',
                    Order::whereNotIn('status', ['delivered', 'cancelled', 'refunded'])->select('id'))->exists(),
                409, 'ابتدا کارها و تسویه‌های طراح را ببندید.');
        }
        app(Cart::class)->remove(CartOwner::user($id), null, 'fa');
        $this->contacts($user)->update(['name' => 'حذف‌شده', 'phone_number' => null, 'email' => null,
            'ip_address' => null, 'company_name' => null, 'body' => '', 'admin_notes' => null]);
        foreach ($orders as $order) {
            $snapshot = $order->snapshot;
            unset($snapshot['recipient'], $snapshot['address']);
            $order->snapshot = $snapshot;
            $order->design_contact = null;
            $order->save();
        }
        foreach (['marketplace_addresses', 'checkout_shipping', 'seller_request_files', 'seller_requests',
            'designer_seo', 'catalog_questions', 'catalog_reviews', 'cart_lines', 'cart_reservations'] as $table) {
            DB::table($table)->where('user_id', $id)->delete();
        }
        DB::table('designer_slug_history')->where('user_id', $id)->delete();
        DB::table('editor_projects')->where('user_id', $id)->lockForUpdate()->get()
            ->each(fn ($project) => \Modules\Catalog\Services\EditorProjects::remove($project));
        DB::table('content_translations')->where('designer_id', $id)->delete();
        DB::table('designer_bank_accounts')->where('designer_id', $id)->delete();
        DB::table('designer_bank_changes')->where('designer_id', $id)->delete();
        $user->notifications()->delete();
        $user->syncRoles([]);
        $user->syncPermissions([]);
        $user->forceFill([
            'first_name' => 'حذف‌شده', 'last_name' => '', 'is_active' => false, 'password' => bcrypt(Str::random(64)),
            'phone' => null, 'email' => null, 'contact_email' => null, 'national_id' => null, 'national_id_key' => null,
            'birth_date' => null, 'gender' => null, 'display_name' => null, 'about' => null, 'notes' => null,
            'artist_links' => null, 'artist_specialties' => null,
            'avatar_id' => null, 'designer_application' => null, 'designer_rejection_reason' => null, 'artist_key' => null,
            'requested_counterparty_name' => null, 'region_id' => null, 'country_id' => null, 'position' => null,
            'deleted_at' => now(),
        ]);
        DB::afterCommit(fn () => SellerRequests::disk()->deleteDirectory("seller-requests/$id"));
    }
}