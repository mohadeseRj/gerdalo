<?php

namespace Modules\Auth\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Modules\Users\Models\User;
use Symfony\Component\HttpFoundation\Response;

/**
 * Restricts access to dashboard section: only customer and webmaster.
 * Website editors (type = website_editor) are not allowed; they use website-only routes.
 * Use this on all dashboard route groups so the two sections do not affect each other.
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

        $allowed = [User::TYPE_CUSTOMER, User::TYPE_WEBMASTER];
        if (! in_array($user->type, $allowed, true)) {
            return response()->json([
                'success' => false,
                'message' => 'Forbidden. This area is for dashboard users only.',
            ], 403);
        }

        return $next($request);
    }
}
