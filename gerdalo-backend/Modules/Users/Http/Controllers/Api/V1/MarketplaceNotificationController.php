<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;
use Modules\Users\Notifications\MarketplaceNotice;

final class MarketplaceNotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']]);

        $page = $request->user()->notifications()->where('type', MarketplaceNotice::TYPE)->orderByDesc('id')
            ->paginate(15)->through(fn (DatabaseNotification $notice) => [
                'id' => $notice->id,
                'kind' => $notice->data['kind'],
                'message' => $notice->data['message'],
                'created_at' => $notice->created_at,
                'read_at' => $notice->read_at,
            ]);

        return $this->panelPage($page)->header('Cache-Control', 'private, no-store');
    }

    public function unread(Request $request): JsonResponse
    {
        $count = $request->user()->unreadNotifications()->where('type', MarketplaceNotice::TYPE)->count();

        return $this->panelData(['count' => $count])->header('Cache-Control', 'private, no-store');
    }

    public function markRead(Request $request, string $notification): JsonResponse
    {
        $notice = $request->user()->notifications()->where('type', MarketplaceNotice::TYPE)->findOrFail($notification);
        $notice->markAsRead();

        return $this->panelData(['read_at' => $notice->read_at])->header('Cache-Control', 'private, no-store');
    }
}
