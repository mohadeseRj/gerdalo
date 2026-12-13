<?php

namespace Modules\Auth\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Modules\Users\Models\User;
use Symfony\Component\HttpFoundation\Response;

/**
 * Restricts access to marketplace account areas: customer and designer only.
 * Platform admins use CMS routes under check-user-type:admin.
 */
class EnsureDashboardAccess
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated.',
            ], 401);
        }

        $allowed = [User::TYPE_CUSTOMER, User::TYPE_DESIGNER];
        if (! in_array($user->type, $allowed, true)) {
            return response()->json([
                'success' => false,
                'message' => 'Forbidden. This area is for marketplace users only.',
            ], 403);
        }

        return $next($request);
    }
}
