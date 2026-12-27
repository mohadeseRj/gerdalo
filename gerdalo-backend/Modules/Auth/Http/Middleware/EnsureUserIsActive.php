<?php

namespace Modules\Auth\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'success' => false,
                'code' => 'UNAUTHENTICATED',
                'message' => 'Unauthenticated.',
            ], 401);
        }

        if ($request->bearerToken() && (int) Auth::guard('api')->payload()->get('session_version') !== (int) $user->session_version) {
            return response()->json(['code' => 'UNAUTHENTICATED'], 401);
        }

        if (! $user->is_active) {
            try {
                Auth::guard('api')->logout();
            } catch (\Tymon\JWTAuth\Exceptions\JWTException $e) {
                // Token already expired/invalid.
            }

            return response()->json([
                'success' => false,
                'code' => 'LOGIN_DISABLED',
                'message' => 'Your account is pending approval. Please wait for an administrator to activate your account.',
            ], 403);
        }

        return $next($request);
    }
}
