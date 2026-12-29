<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Exceptions\CodedError;
use App\Services\MarketplaceSettings;
use App\Support\InputText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;
use Modules\Users\Services\Money\BankAccounts;
use Modules\Users\Services\Money\Earnings;
use Modules\Users\Services\Money\EarningRows;
use Modules\Users\Services\Money\Ledger;
use Modules\Users\Services\Money\Payouts;
use Modules\Users\Services\Money\PhoneCode;
use Modules\Users\Services\SellerRequests;
use Modules\Users\Support\DesignerAccess;

/** "Income and withdrawal" of the studio (F-348 to F-353, F-368). Everything is the signed-in designer's own. */
final class DesignerEarningsController
{
    public function __construct(private readonly Payouts $payouts, private readonly BankAccounts $banks,
        private readonly Earnings $earnings, private readonly EarningRows $rows) {}

    public function show(Request $request): JsonResponse
    {
        $data = $request->validate(['page' => 'sometimes|integer|min:1']);
        $user = $request->user();
        // Shares whose waiting time just ended show as free without waiting for the schedule.
        $this->earnings->sweep($user->id);
        $balances = Ledger::balances($user->id);
        $bank = $this->banks->current($user->id);
        $pending = $this->banks->pending($user->id);
        $minimum = MarketplaceSettings::read()['values']['minimum_payout'];
        $debt = DB::table('seller_registration_debts')->where('user_id', $user->id)->first();
        $moves = DB::table('designer_ledger')->where('designer_id', $user->id)->whereIn('type', ['adjust', 'waive', 'recover'])
            ->orderByDesc('id')->limit(50)->get();
        $last = DB::table('designer_bank_changes')->where('designer_id', $user->id)->orderByDesc('id')->first();

        return response()->json([
            'balances' => array_intersect_key($balances, array_flip(['pending', 'available', 'settling', 'paid', 'owed'])),
            'debt' => $debt ? [
                'initial' => (int) $debt->amount_toman, 'remaining' => (int) $debt->remaining_toman,
                'deducted' => (int) DB::table('designer_earnings')->where('designer_id', $user->id)->whereNull('reversed_at')->sum('debt_toman'),
                'waived' => -(int) $moves->where('type', 'waive')->sum('debt'),
            ] : null,
            'payout' => [
                'minimum' => $minimum === null || $minimum === '' ? null : (int) $minimum,
                'blocked' => $this->payouts->blocked($user->id, $balances, $bank),
            ],
            'bank' => BankAccounts::masked($bank),
            'bank_change' => $pending ? BankAccounts::masked($this->banks->open($pending->payload)) : null,
            'bank_rejected' => !$pending && $last?->status === 'rejected' ? (string) $last->reason : null,
            'payouts' => DB::table('designer_payouts')->where('designer_id', $user->id)->orderByDesc('id')->limit(50)->get()
                ->map(fn ($payout) => $this->payout($payout)),
            'adjustments' => $moves->map(fn ($move) => [
                'id' => $move->id, 'type' => $move->type, 'amount' => (int) ($move->type === 'waive' ? -$move->debt : $move->available),
                'reason' => $move->reason, 'at' => $this->time($move->created_at),
            ])->values(),
            'rows' => $this->rows->page($user->id, (int) ($data['page'] ?? 1)),
            'access_stopped' => $user->designer_status === DesignerAccess::DISABLED,
        ])->header('Cache-Control', 'private, no-store');
    }

    public function request(Request $request): JsonResponse
    {
        InputText::normalizeNumbers($request, 'amount');
        $data = $request->validate(['amount' => 'required|integer|min:1']);
        $id = $this->payouts->request($request->user(), (int) $data['amount']);

        return response()->json(['id' => $id], 201);
    }

    public function cancel(Request $request, int $id): JsonResponse
    {
        $this->payouts->cancel($request->user(), $id);

        return response()->json(['cancelled' => true]);
    }

    public function code(Request $request, PhoneCode $codes): JsonResponse
    {
        if ($this->banks->pending($request->user()->id)) throw new CodedError('bank_change');

        return response()->json($codes->send($request->user()));
    }

    public function bank(Request $request, PhoneCode $codes): JsonResponse
    {
        InputText::normalizeNumbers($request, 'card', 'code');
        $request->merge(['iban' => strtoupper(str_replace([' ', '-'], '', InputText::normalizeDigits((string) $request->input('iban'))))]);
        $data = $request->validate(['iban' => 'required|string', 'card' => 'required|string|regex:/\A[0-9]{16}\z/',
            'holder' => 'required|string|max:200', 'code' => 'required|string|max:10']);
        if (!SellerRequests::validIban($data['iban'])) throw ValidationException::withMessages(['iban' => 'iban_invalid']);
        $codes->confirm($request->user(), $data['code']);
        $this->banks->ask($request->user(), ['iban' => $data['iban'], 'card' => $data['card'], 'holder' => trim($data['holder'])]);

        return response()->json(['requested' => true], 201);
    }

    public function stopState(Request $request): JsonResponse
    {
        $open = DB::table('designer_stop_requests')->where('open_designer_id', $request->user()->id)->first();

        return response()->json(['requested_at' => $open ? $this->time($open->created_at) : null])
            ->header('Cache-Control', 'private, no-store');
    }

    /** The team settles open orders and income before stopping the access (F-370). */
    public function stop(Request $request): JsonResponse
    {
        abort_unless($request->user()->designer_status === DesignerAccess::APPROVED, 409);
        $data = $request->validate(['note' => 'nullable|string|max:1000']);
        DB::transaction(function () use ($request, $data) {
            User::lockForUpdate()->findOrFail($request->user()->id);
            if (DB::table('designer_stop_requests')->where('open_designer_id', $request->user()->id)->exists()) return;
            DB::table('designer_stop_requests')->insert(['designer_id' => $request->user()->id, 'open_designer_id' => $request->user()->id,
                'note' => $data['note'] ?? null, 'created_at' => now()]);
            DB::afterCommit(fn () => rescue(fn () => NoticePublisher::admins('admin_stop_request')));
        });

        return $this->stopState($request);
    }

    private function payout(object $payout): array
    {
        return [
            'id' => $payout->id, 'amount' => (int) $payout->amount_toman, 'status' => $payout->status, 'reason' => $payout->reason,
            'date' => $payout->transfer_date, 'tracking' => $payout->tracking_code, 'at' => $this->time($payout->created_at),
            'iban' => substr($this->banks->open($payout->bank)['iban'], -4),
        ];
    }

    private function time(string $value): string
    {
        return \Illuminate\Support\Carbon::parse($value, config('app.timezone'))->toIso8601String();
    }
}
