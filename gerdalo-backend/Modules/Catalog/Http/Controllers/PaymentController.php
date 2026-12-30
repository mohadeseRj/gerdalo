<?php

namespace Modules\Catalog\Http\Controllers;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\Payment\Payments;
use Modules\Catalog\Services\Payment\TestGateway;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;

/** Paying, the result of a payment and the development bank page. */
final class PaymentController
{
    use ResolvesBuyer;

    public function __construct(private readonly Payments $payments, private readonly Cart $cart) {}

    public function pay(Request $request)
    {
        $data = $request->validate(['quote' => 'required|string|size:64', 'gateway' => 'nullable|string|max:20']);

        return $this->answer($request, fn ($user, $locale) => $this->payments->pay($user, $data['quote'], $data['gateway'] ?? null, $locale));
    }

    public function show(Request $request, int $order)
    {
        return $this->answer($request, fn ($user, $locale) => $this->payments->status($user, $order, $locale));
    }

    public function cancel(Request $request, int $order)
    {
        return $this->answer($request, function ($user, $locale) use ($order) {
            $this->payments->cancel($user, $order);

            return $this->payments->status($user, $order, $locale);
        });
    }

    /** Where the gateway sends the buyer back. Only the token is read; the result is asked for. */
    public function callback(Request $request)
    {
        $token = (string) $request->input('token');
        $attempt = DB::table('payment_attempts')->where('token', $token)->first();
        abort_unless($attempt, 404);
        rescue(fn () => $this->payments->resolve($attempt->id, returned: true));
        $order = Order::findOrFail($attempt->order_id);
        $prefix = $order->locale === 'en' ? '/en' : '';
        // The payer of a link has no account session here; the link page shows the result.
        $page = $order->manual ? "/pay/$order->pay_token/" : "/checkout/result/?order=$order->id";

        return redirect()->away(rtrim(config('app.frontend_url'), '/').$prefix.$page);
    }

    public function link(Request $request, string $token)
    {
        return $this->guest($request, fn ($locale) => $this->payments->linkStatus($token, $locale));
    }

    public function payLink(Request $request, string $token)
    {
        $data = $request->validate(['gateway' => 'nullable|string|max:20']);

        return $this->guest($request, fn ($locale) => $this->payments->payLink($token, $data['gateway'] ?? null, $locale));
    }

    private function guest(Request $request, Closure $action)
    {
        $this->cart->sweep();
        try {
            $data = $action($request->query('locale') === 'en' ? 'en' : 'fa');
            $status = 200;
        } catch (CartError $error) {
            $data = ['code' => $error->reason];
            $status = $error->status;
        }

        return response()->json($data, $status)->header('Cache-Control', 'private, no-store')->header('X-Robots-Tag', 'noindex');
    }

    public function testPage(string $token)
    {
        abort_unless(TestGateway::allowed(), 404);
        $session = TestGateway::session($token);
        abort_unless($session, 404);
        $amount = number_format($session['amount']);
        $labels = [
            'paid' => 'پرداخت موفق / Pay', 'failed' => 'پرداخت ناموفق / Fail', 'cancelled' => 'انصراف / Cancel',
            'unknown' => 'نتیجهٔ نامشخص / Unknown', 'mismatch' => 'مبلغ مغایر / Wrong amount',
        ];
        $buttons = '';
        foreach (TestGateway::OUTCOMES as $outcome) {
            $buttons .= "<button name=\"outcome\" value=\"$outcome\">{$labels[$outcome]}</button>";
        }
        $html = <<<HTML
<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>درگاه آزمایشی</title><style>
body{font-family:Tahoma,sans-serif;max-width:360px;margin:40px auto;padding:0 16px;text-align:center}
button{display:block;width:100%;min-height:44px;margin:8px 0;font:inherit;cursor:pointer}
</style></head><body><h1>درگاه آزمایشی</h1><p>فقط محیط توسعه. پولی جابه‌جا نمی‌شود.</p>
<p><strong>{$amount} ریال</strong></p><form method="post">$buttons</form></body></html>
HTML;

        return response($html)->header('Cache-Control', 'no-store');
    }

    public function testAnswer(Request $request, string $token)
    {
        abort_unless(TestGateway::allowed(), 404);
        $data = $request->validate(['outcome' => 'required|in:'.implode(',', TestGateway::OUTCOMES)]);
        $session = TestGateway::session($token);
        abort_unless($session, 404);
        TestGateway::answer($token, $data['outcome']);

        return redirect()->away($session['return']);
    }

    private function answer(Request $request, Closure $action)
    {
        $user = $this->member($request);
        abort_unless($user, 401);
        $locale = $request->query('locale') === 'en' ? 'en' : 'fa';
        $this->cart->sweep();
        try {
            $data = $action($user, $locale);
            $status = isset($data['refused']) ? 409 : 200;
            if (($data['refused'] ?? null) === 'stopped') {
                $data['message'] = $locale === 'fa'
                    ? 'فروش یکی از محصولات سبد متوقف شده است. آن را از سبد حذف کنید و دوباره به پرداخت بروید.'
                    : 'A product in your cart is no longer for sale. Remove it and return to checkout.';
            }
        } catch (CartError $error) {
            $data = ['code' => $error->reason] + $error->data;
            $status = $error->status;
        }

        return response()->json($data, $status)->header('Cache-Control', 'private, no-store');
    }
}
