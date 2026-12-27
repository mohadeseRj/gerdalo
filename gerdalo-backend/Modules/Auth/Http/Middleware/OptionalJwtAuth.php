<?php

namespace Modules\Auth\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;
use Tymon\JWTAuth\Facades\JWTAuth;
use Tymon\JWTAuth\Exceptions\JWTException;

/**
 * Optionally authenticate the request when a Bearer token is present.
 * Does not throw or return 401 when token is absent or invalid.
 * Use for public routes that should include user-specific data when logged in.
 */
class OptionalJwtAuth
{
    public function handle(Request $request, Closure $next): Response
    {
        if (!$request->bearerToken()) {
            return $next($request);
        }

        try {
            $user = JWTAuth::parseToken()->authenticate();
            if ($user && (int) JWTAuth::getPayload()->get('session_version') === (int) $user->session_version) {
                Auth::guard('api')->setUser($user);
            }
        } catch (JWTException) {
            // Token invalid/expired – continue as guest
        }

        return $next($request);
    }
}
