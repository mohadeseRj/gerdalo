<?php

namespace Modules\Auth\Http\Middleware;

use Closure;
use Illuminate\Auth\Middleware\Authenticate;
use Illuminate\Support\Facades\DB;
use Modules\Auth\Support\PanelMobile;

final class PanelAuthenticate extends Authenticate
{
    public function handle($request, Closure $next, ...$guards)
    {
        $this->authenticate($request, $guards);
        $user = $request->user();
        if (!$user?->isAdmin() || (app()->runningUnitTests() && !$request->bearerToken())) {
            return $next($request);
        }

        $now = now();
        $session = DB::table('panel_sessions')->where('token_hash', hash('sha256', (string) $request->bearerToken()))
            ->where('user_id', $user->id)->where('started_at', '>', $now->copy()->subHours(12))
            ->where('last_activity_at', '>', $now->copy()->subHours(2));
        if (!$user->is_active || !PanelMobile::allowed($user) || !$session->exists()) {
            return response()->json(['success' => false, 'code' => 'SESSION_EXPIRED', 'message' => 'نشست پایان یافته است.'], 401);
        }
        if (!$request->is('*/menu-badges', '*/auth/me')) {
            $session->update(['last_activity_at' => $now]);
        }
        return $next($request);
    }
}
