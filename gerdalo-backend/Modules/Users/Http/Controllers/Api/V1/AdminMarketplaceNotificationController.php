<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;
use Modules\Log\Services\LogService;
use Modules\Users\Models\MarketplaceNoticeDispatch;
use Modules\Users\Models\User;
use Modules\Users\Notifications\MarketplaceNotice;

final class AdminMarketplaceNotificationController extends Controller
{
    public function recipients(Request $request): JsonResponse
    {
        $data = $request->validate(['q' => ['nullable', 'string', 'max:100']]);
        $query = $this->marketplaceRecipients();
        foreach (preg_split('/\s+/u', $data['q'] ?? '', -1, PREG_SPLIT_NO_EMPTY) as $word) {
            $pattern = $this->containsPattern($word);
            $query->where(function (Builder $search) use ($pattern) {
                foreach (['first_name', 'last_name', 'phone', 'email'] as $field) {
                    $search->orWhereRaw("$field LIKE ? ESCAPE '!'", [$pattern]);
                }
            });
        }

        return $this->panelData($query->latest('id')->limit(20)->get(['id', 'first_name', 'last_name', 'phone', 'email']))
            ->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'request_id' => ['required', 'uuid'],
            'message' => ['required', 'string', 'max:2000'],
            'audience' => ['required', 'in:all,selected'],
            'recipient_ids' => ['exclude_unless:audience,selected', 'required', 'array'],
            'recipient_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
        ]);
        $ids = array_map('intval', $data['recipient_ids'] ?? []);
        sort($ids, SORT_NUMERIC);
        $hash = hash('sha256', json_encode([$data['audience'], $data['message'], $ids], JSON_THROW_ON_ERROR));
        $sender = $request->user();

        $dispatch = DB::transaction(function () use ($data, $ids, $hash, $sender) {
            $dispatch = MarketplaceNoticeDispatch::query()->createOrFirst(
                ['id' => $data['request_id']],
                ['sender_id' => $sender->id, 'payload_hash' => $hash],
            );
            abort_unless($dispatch->sender_id === $sender->id && hash_equals($dispatch->payload_hash, $hash), 409);
            if (! $dispatch->wasRecentlyCreated) {
                return $dispatch;
            }

            $query = $this->marketplaceRecipients()->select('id');
            if ($data['audience'] === 'selected') {
                $query->whereIntegerInRaw('id', $ids);
            } else {
                $query->where('id', '<=', (int) $query->max('id'));
            }
            $sent = 0;
            $query->chunkById(200, function ($recipients) use ($data, &$sent) {
                Notification::sendNow($recipients, new MarketplaceNotice(MarketplaceNotice::ANNOUNCEMENT, $data['message']));
                $sent += $recipients->count();
            });
            if ($data['audience'] === 'selected' && $sent !== count($ids)) {
                throw ValidationException::withMessages(['recipient_ids' => 'Select active marketplace users.']);
            }

            $dispatch->update(['sent_count' => $sent]);
            LogService::audit($sender, 'user', 'marketplace_notice.sent', [
                'dispatch_id' => $dispatch->id, 'audience' => $data['audience'], 'sent_count' => $sent,
            ]);

            return $dispatch;
        }, 3);

        return $this->panelData(['sent_count' => $dispatch->sent_count], $dispatch->wasRecentlyCreated ? 201 : 200);
    }

    private function marketplaceRecipients(): Builder
    {
        return User::query()->marketplace()->where('is_active', true);
    }
}
