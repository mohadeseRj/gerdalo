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
            // #region agent log
            try {
                $authHeader = $request->header('Authorization');
                file_put_contents(
                    dirname(base_path()) . DIRECTORY_SEPARATOR . 'debug-fb5895.log',
                    json_encode([
                        'sessionId' => 'fb5895',
                        'runId' => 'pre-fix',
                        'hypothesisId' => 'A',
                        'location' => 'EnsureUserIsActive.php',
                        'message' => 'middleware 401 no user',
                        'data' => [
                            'path' => $request->path(),
                            'hasAuthHeader' => is_string($authHeader) && $authHeader !== '',
                            'authHeaderLen' => is_string($authHeader) ? strlen($authHeader) : 0,
                        ],
                        'timestamp' => (int) round(microtime(true) * 1000),
                    ]) . "\n",
                    FILE_APPEND
                );
            } catch (\Throwable) {
            }
            // #endregion
            return response()->json([
                'success' => false,
                'code' => 'UNAUTHENTICATED',
                'message' => 'Unauthenticated.',
            ], 401);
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
