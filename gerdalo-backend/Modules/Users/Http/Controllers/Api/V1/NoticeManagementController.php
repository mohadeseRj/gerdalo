<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Users\Notifications\NoticeCatalog;
use Modules\Users\Notifications\NoticeDelivery;
use Modules\Users\Notifications\NoticePublisher;

final class NoticeManagementController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $sections = NoticePublisher::sections($user);
        $templates = $user->can('panel.settings.view') ? NoticeCatalog::templates() : [];
        $inbox = $user->notifications()->where('notice_group', 'admin')->whereIn('notice_section', $sections)
            ->where('created_at', '>', now()->subDays(90))->latest()->limit(100)->get()->map(fn ($row) => [
                'title' => $row->data['title']['fa'], 'message' => $row->data['body']['fa'], 'time' => $row->created_at,
                // A new question opens its queue from here.
                'path' => ($row->data['kind'] ?? null) === 'admin_question' ? '/grdl-pnl/reviews/?type=question' : null,
            ]);
        $failed = DB::table('notice_deliveries')->whereIn('section', $sections)->where('status', 'failed')
            ->join('notifications', 'notifications.id', '=', 'notice_deliveries.notice_id')
            ->where('notifications.created_at', '>', now()->subDays(90))
            ->orderByDesc('notice_deliveries.updated_at')->get(['notice_id', 'channel', 'section', 'attempts', 'error', 'notice_deliveries.updated_at'])
            ->map(function ($row) use ($user) {
                $row->retry = $user->can("panel.$row->section.update");
                return $row;
            });
        return $this->panelData(compact('inbox', 'failed', 'templates') + ['editable' => $user->can('panel.settings.update')])
            ->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request, string $event)
    {
        abort_unless($request->user()->can('panel.settings.update'), 403);
        NoticeCatalog::update($event, $request->validate(['fa' => 'required|string|max:2000', 'en' => 'required|string|max:2000']));
        return $this->index($request);
    }

    public function retry(Request $request, string $id)
    {
        $delivery = DB::table('notice_deliveries')->where('notice_id', $id)->where('status', 'failed')
            ->whereIn('notice_id', DB::table('notifications')->where('created_at', '>', now()->subDays(90))->select('id'))
            ->whereIn('section', NoticePublisher::sections($request->user()))->first();
        abort_unless($delivery, 404);
        abort_unless($request->user()->can("panel.$delivery->section.update"), 403);
        NoticeDelivery::attempt($id);
        return $this->index($request);
    }
}
