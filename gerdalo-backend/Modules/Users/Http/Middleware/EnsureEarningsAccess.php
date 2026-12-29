<?php

namespace Modules\Users\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Modules\Users\Support\DesignerAccess;
use Symfony\Component\HttpFoundation\Response;

/** Income and withdrawal stay open to a designer whose selling was stopped (F-364). */
final class EnsureEarningsAccess
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->bearerToken() && (int) auth('api')->payload()->get('session_version') !== (int) $request->user()->session_version) {
            abort(401);
        }
        $user = $request->user();
        abort_unless($user && $user->is_active && $user->isDesigner()
            && in_array($user->designer_status, [DesignerAccess::APPROVED, DesignerAccess::DISABLED], true), 403);

        return $next($request);
    }
}
