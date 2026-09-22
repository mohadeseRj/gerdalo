<?php

namespace Modules\Auth\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckDirectoryAccess
{
    /**
     * Handle an incoming request. Allows access only if the user has directory permission.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated.',
            ], 401);
        }

        if (! $user->can_access_directory) {
            return response()->json([
                'success' => false,
                'message' => 'Forbidden. You do not have permission to access the Directory.',
            ], 403);
        }

        return $next($request);
    }
}
