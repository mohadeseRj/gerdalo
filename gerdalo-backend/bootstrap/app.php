<?php

use App\Exceptions\CodedError;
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
            'auth' => \Modules\Auth\Http\Middleware\PanelAuthenticate::class,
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
                        'message' => 'به این بخش دسترسی نداری',
                    ], 403);
                }

                if ($exception instanceof CodedError) {
                    return response()->json([
                        'status' => false,
                        'code' => $exception->reason,
                        'message' => $exception->reason,
                    ], $exception->status);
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
                    ], $statusCode, $statusCode === 429 && $response->headers->has('Retry-After')
                        ? ['Retry-After' => $response->headers->get('Retry-After')] : []);
                }
            }

            return $response;
        });
    })
    ->create();
