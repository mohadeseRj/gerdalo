<?php

namespace Modules\Catalog\Services\Orders;

use App\Support\InputText;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\CartError;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;

/** The design step of an order with a pack, next to the order's own status (D-11, F-281 to F-285). */
final class DesignRequests
{
    /** Paid, and the team does not know yet how to reach the buyer. */
    public const CONTACT = 'contact';

    /** The buyer's details are in; the team talks with them outside the site. */
    public const COORDINATION = 'coordination';

    /** A version is with the team and the buyer, outside the site. */
    public const REVIEW = 'review';

    /** The buyer and the team both approved; printing can follow. */
    public const APPROVED = 'approved';

    public const MESSENGERS = ['telegram', 'bale', 'eitaa', 'rubika', 'whatsapp'];

    /** @return array{stage: string, open: bool, phone: string, contact: ?array}|null */
    public static function present(Order $order): ?array
    {
        if (!$order->design_stage) return null;

        return [
            'stage' => $order->design_stage,
            // A cancelled order asks for nothing.
            'open' => in_array($order->status, OrderWorkflow::STATUSES, true),
            // The verified mobile of the account, offered in the form; changing it here changes nothing else.
            'phone' => self::mobile((string) DB::table('users')->where('id', $order->user_id)->value('phone')),
            'contact' => self::contact($order->design_contact),
        ];
    }

    public static function contact(?string $stored): ?array
    {
        return $stored ? json_decode(Crypt::decryptString($stored), true, flags: JSON_THROW_ON_ERROR) : null;
    }

    public static function mobile(string $value): string
    {
        $digits = preg_replace('/[\s\-]/', '', InputText::normalizeDigits($value));

        return preg_replace('/^(\+98|0098|98)?0?(9\d{9})$/', '0$2', $digits);
    }

    /** The first complete form is kept; sending the same one again changes nothing. */
    public function submit(int $id, User $buyer, array $contact): Order
    {
        return DB::transaction(function () use ($id, $buyer, $contact) {
            $order = Order::whereNotNull('quote')->where('user_id', $buyer->id)->lockForUpdate()->find($id);
            if (!$order || !$order->design_stage) throw new CartError('missing', 404);
            if (!in_array($order->status, OrderWorkflow::STATUSES, true)) throw new OrderConflict($order->status);
            if ($order->design_stage !== self::CONTACT) {
                if (self::contact($order->design_contact) == $contact) return $order;
                throw new CartError('already');
            }
            $order->forceFill([
                'design_stage' => self::COORDINATION,
                'design_contact' => Crypt::encryptString(json_encode($contact, JSON_THROW_ON_ERROR)),
            ])->save();
            // The history says that it arrived; the details stay encrypted on the order only.
            DB::table('order_events')->insert(['order_id' => $order->id, 'type' => 'design_contact', 'created_at' => now()]);

            return $order;
        }, 5);
    }
}
