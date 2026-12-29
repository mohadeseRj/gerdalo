<?php

namespace Modules\Catalog\Http\Controllers;

use App\Support\InputText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Catalog\Services\SalesStop;
use Modules\Log\Models\LogEntry;

/** "Stop taking orders" and "resume selling", for the general manager only (F-426). */
final class SalesStopController
{
    public function show(Request $request): JsonResponse
    {
        $this->managerOnly($request);

        return response()->json([
            'message' => SalesStop::message(),
            'history' => LogEntry::whereIn('action', ['sales.stopped', 'sales.resumed'])->latest('id')->limit(10)->get()
                ->map(fn ($row) => [
                    'id' => $row->id, 'action' => $row->action, 'actor' => $row->actor_name,
                    'message' => $row->meta['message'] ?? null, 'at' => $row->created_at->toIso8601ZuluString(),
                ]),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function stop(Request $request): JsonResponse
    {
        $this->managerOnly($request);
        if (is_string($request->input('message'))) $request->merge(['message' => InputText::normalize($request->input('message'))]);
        $data = $request->validate(['message' => 'required|string|max:500'], ['message.required' => 'پیام توقف را بنویسید.']);
        SalesStop::set($request->user(), $data['message']);

        return $this->show($request);
    }

    public function resume(Request $request): JsonResponse
    {
        $this->managerOnly($request);
        SalesStop::set($request->user(), null);

        return $this->show($request);
    }

    private function managerOnly(Request $request): void
    {
        abort_unless($request->user()->hasRole(PermissionCatalog::SUPER_ADMIN_ROLE), 403);
    }
}
