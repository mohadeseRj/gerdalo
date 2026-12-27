<?php

namespace Modules\Users\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Modules\Users\Policies\DesignerPanelPolicy;
use Symfony\Component\HttpFoundation\Response;

final class EnsureDesignerAccess
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->bearerToken() && (int) auth('api')->payload()->get('session_version') !== (int) $request->user()->session_version) {
            abort(401);
        }
        abort_unless($request->user() && DesignerPanelPolicy::access($request->user()), 403);

        return $next($request);
    }
}
