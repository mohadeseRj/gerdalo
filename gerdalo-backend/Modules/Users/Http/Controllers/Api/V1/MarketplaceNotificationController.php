<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;
use Modules\Users\Notifications\MarketplaceNotice;

final class MarketplaceNotificationController extends Controller
{
    private function notices(Request $request)
    {
        return $request->user()->notifications()->where('type', MarketplaceNotice::TYPE)
            ->where('created_at', '>', now()->subDays(90));
    }

    public function readAll(Request $request): JsonResponse
    {
        $count = $this->notices($request)->whereNull('read_at')->update(['read_at' => now()]);
        return $this->panelData(['count' => $count]);
    }

    public function index(Request $request): JsonResponse
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']]);

        $request->validate(['filter' => 'sometimes|in:studio,restock']);
        $page = $this->notices($request)
            ->when($request->filter === 'studio', fn ($query) => $query->where('notice_group', 'studio'))
            ->when($request->filter === 'restock', fn ($query) => $query->where('data->kind', 'restock'))
            ->latest('created_at')->orderByDesc('id')
            ->paginate(15)->through(fn (DatabaseNotification $notice) => [
                'id' => $notice->id,
                'kind' => $notice->data['kind'],
                'message' => $notice->data['body'][app()->getLocale()] ?? $notice->data['message'],
                'title' => $notice->data['title'][app()->getLocale()] ?? null,
                'path' => $notice->data['paths'][app()->getLocale()] ?? $notice->data['path'] ?? ($notice->data['kind'] === 'announcement' ? null : '/studio/become-designer/'),
                'created_at' => $notice->created_at,
                'read_at' => $notice->read_at,
            ]);

        return $this->panelPage($page)->header('Cache-Control', 'private, no-store');
    }

    public function unread(Request $request): JsonResponse
    {
        $count = $this->notices($request)->whereNull('read_at')->count();

        return $this->panelData(['count' => $count])->header('Cache-Control', 'private, no-store');
    }

    public function markRead(Request $request, string $notification): JsonResponse
    {
        $notice = $this->notices($request)->findOrFail($notification);
        $notice->markAsRead();

        return $this->panelData(['read_at' => $notice->read_at])->header('Cache-Control', 'private, no-store');
    }
}
