<?php

namespace Modules\Users\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Modules\Users\Support\DesignerAccess;
use Symfony\Component\HttpFoundation\Response;

final class EnsureDesignerAccess
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless($request->user() && DesignerAccess::allowsPanel($request->user()), 403);

        return $next($request);
    }
}
