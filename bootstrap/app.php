<?php

use App\Http\Middleware\SetLocale;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Exceptions\UnauthorizedException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {

        // Log non-GET API requests (runs after response)
        $middleware->appendToGroup('api', \Modules\Log\Http\Middleware\LogNonGetRequestMiddleware::class);

        // Route middleware alias
        $middleware->alias([
            'set-locale' => SetLocale::class,
            'optional-jwt-auth' => \Modules\Auth\Http\Middleware\OptionalJwtAuth::class,
            'check-role' => \Modules\Auth\Http\Middleware\CheckRole::class,
            'check-user-type' => \Modules\Auth\Http\Middleware\CheckUserType::class,
            'ensure-user-active' => \Modules\Auth\Http\Middleware\EnsureUserIsActive::class,
            'role' => \Spatie\Permission\Middleware\RoleMiddleware::class,
            'permission' => \Spatie\Permission\Middleware\PermissionMiddleware::class,
            'role_or_permission' => \Spatie\Permission\Middleware\RoleOrPermissionMiddleware::class,
        ]);

        // Define guest redirection logic
        $middleware->redirectGuestsTo(function ($request) {
            if ($request->is('api/*')) {
                return null;
            }
            
            return route('login');
        });
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Force JSON responses for API routes
        $exceptions->shouldRenderJsonWhen(function ($request, Throwable $e) {
            if ($request->is('api/*')) {
                return true;
            }

            return $request->expectsJson();
        });

        // Custom validation error response format
        $exceptions->respond(function ($response, Throwable $exception, $request) {
            // Only format for API routes
            if ($request->is('api/*')) {
                $statusCode = $response->getStatusCode();

                // Handle authentication errors (401)
                if ($exception instanceof AuthenticationException) {
                    // #region agent log
                    try {
                        $authHeader = $request->header('Authorization');
                        $jwtDetail = null;
                        $tokenPrefix = null;
                        if (is_string($authHeader) && str_starts_with($authHeader, 'Bearer ')) {
                            $rawToken = substr($authHeader, 7);
                            $tokenPrefix = substr($rawToken, 0, 16);
                            try {
                                $payload = \Tymon\JWTAuth\Facades\JWTAuth::setToken($rawToken)->getPayload();
                                $jwtDetail = [
                                    'stage' => 'payload_ok',
                                    'sub' => $payload->get('sub'),
                                    'jti' => $payload->get('jti'),
                                    'exp' => $payload->get('exp'),
                                    'iat' => $payload->get('iat'),
                                    'prv' => $payload->get('prv'),
                                ];
                                try {
                                    $authUser = \Tymon\JWTAuth\Facades\JWTAuth::setToken($rawToken)->authenticate();
                                    $jwtDetail['authenticate'] = $authUser ? ('user:'.$authUser->id) : 'false';
                                } catch (\Throwable $authEx) {
                                    $jwtDetail['authenticate_err'] = get_class($authEx).':'.$authEx->getMessage();
                                }
                            } catch (\Throwable $jwtEx) {
                                $jwtDetail = [
                                    'stage' => 'payload_fail',
                                    'error' => get_class($jwtEx).':'.$jwtEx->getMessage(),
                                ];
                            }
                        }
                        file_put_contents(
                            dirname(base_path()) . DIRECTORY_SEPARATOR . 'debug-fb5895.log',
                            json_encode([
                                'sessionId' => 'fb5895',
                                'runId' => 'pre-fix',
                                'hypothesisId' => 'A2',
                                'location' => 'bootstrap/app.php:AuthenticationException',
                                'message' => 'JWT auth failed detail',
                                'data' => [
                                    'path' => $request->path(),
                                    'hasAuthHeader' => is_string($authHeader) && $authHeader !== '',
                                    'authHeaderLen' => is_string($authHeader) ? strlen($authHeader) : 0,
                                    'tokenPrefix' => $tokenPrefix,
                                    'exceptionMessage' => $exception->getMessage(),
                                    'jwtSecretLen' => strlen((string) config('jwt.secret')),
                                    'jwtSecretSha' => substr(hash('sha256', (string) config('jwt.secret')), 0, 12),
                                    'authModel' => config('auth.providers.users.model'),
                                    'appKeyLen' => strlen((string) config('app.key')),
                                    'jwtDetail' => $jwtDetail,
                                ],
                                'timestamp' => (int) round(microtime(true) * 1000),
                            ]) . "\n",
                            FILE_APPEND
                        );
                    } catch (\Throwable) {
                    }
                    // #endregion
                    return response()->json([
                        'status' => false,
                        'code' => 'UNAUTHENTICATED',
                        'message' => 'Unauthenticated. Please provide a valid authentication token.',
                    ], 401);
                }

                // Handle Spatie permission errors (403)
                if ($exception instanceof UnauthorizedException) {
                    return response()->json([
                        'success' => false,
                        'code' => 'FORBIDDEN',
                        'message' => $exception->getMessage() ?: 'You do not have permission to perform this action.',
                    ], 403);
                }

                // Handle validation errors (422)
                if ($exception instanceof ValidationException) {
                    $errors = $exception->errors();
                    $firstError = reset($errors);
                    $message = is_array($firstError) ? $firstError[0] : $firstError;

                    return response()->json([
                        'status' => false,
                        'code' => 'VALIDATION_ERROR',
                        'message' => $message,
                        'errors' => $errors,
                    ], 422);
                }

                // Handle other errors
                if ($statusCode >= 400) {
                    $message = config('app.debug')
                        ? ($exception->getMessage() ?: 'An error occurred')
                        : 'An error occurred';

                    return response()->json([
                        'status' => false,
                        'code' => 'ERROR',
                        'message' => $message,
                    ], $statusCode);
                }
            }

            return $response;
        });
    })
    ->create();
