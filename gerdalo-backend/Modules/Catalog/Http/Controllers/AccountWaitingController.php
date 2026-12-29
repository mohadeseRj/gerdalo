<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\Orders\DesignRequests;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;

/** "Waiting for you": only what the buyer can act on in the site right now (F-298). */
final class AccountWaitingController
{
    public function __invoke(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return response()->json(['data' => [
            ...$this->payments($user),
            ...$this->revisions($user),
            ...$this->contacts($user),
            ...$this->seller($user),
            ...$this->profile($user),
        ]])->header('Cache-Control', 'private, no-store');
    }

    /** A failed payment while the goods are still held. An unknown result is never offered again. */
    private function payments(User $user): array
    {
        return Order::where('user_id', $user->id)->whereNotNull('quote')->where('status', 'pending_payment')
            ->where('reserved_until', '>', now())->latest('id')->pluck('id')
            ->filter(function (int $order) {
                $attempts = DB::table('payment_attempts')->where('order_id', $order)->orderByDesc('id')->pluck('status');

                return in_array($attempts->first(), ['failed', 'cancelled'], true)
                    && !$attempts->intersect(['open', 'unknown'])->count();
            })
            ->map(fn (int $order) => ['kind' => 'payment', 'order' => $order])->values()->all();
    }

    /** The buyer's own designs only; a custom design is corrected outside the site (F-310). */
    private function revisions(User $user): array
    {
        $items = [];
        foreach (Order::where('user_id', $user->id)->where('status', 'needs_revision')->latest('id')->pluck('id') as $order) {
            $projects = DB::table('order_lines as l')->join('editor_projects as p', 'p.id', 'l.project_id')
                ->where('l.order_id', $order)->whereNull('l.pack_id')->where('p.user_id', $user->id)->pluck('p.id');
            if ($projects->isEmpty()) continue;
            // With several designs the order page lists them.
            $items[] = ['kind' => 'revision', 'order' => $order, 'project' => $projects->count() === 1 ? $projects->first() : null];
        }

        return $items;
    }

    private function contacts(User $user): array
    {
        return Order::where('user_id', $user->id)->where('design_stage', DesignRequests::CONTACT)->latest('id')->get()
            ->filter(fn (Order $order) => DesignRequests::present($order)['open'])
            ->map(fn (Order $order) => ['kind' => 'contact', 'order' => $order->id])->values()->all();
    }

    private function seller(User $user): array
    {
        return in_array($user->designer_status, ['needs_correction', 'rejected'], true) ? [['kind' => 'seller']] : [];
    }

    /** The fields an order still needs (F-301). */
    private function profile(User $user): array
    {
        $values = [
            'first_name' => $user->first_name, 'last_name' => $user->last_name, 'national_id' => $user->national_id,
            'birth_date' => $user->birth_date, 'gender' => in_array($user->gender, ['female', 'male'], true) ? $user->gender : null,
            'contact_email' => $user->contact_email ?? $user->email,
        ];
        $missing = array_keys(array_filter($values, fn ($value) => blank($value)));

        return $missing ? [['kind' => 'profile', 'fields' => $missing]] : [];
    }
}
