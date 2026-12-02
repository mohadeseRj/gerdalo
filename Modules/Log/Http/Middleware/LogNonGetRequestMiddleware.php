<?php

namespace Modules\Log\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Modules\Log\Services\LogService;
use Symfony\Component\HttpFoundation\Response;

class LogNonGetRequestMiddleware
{
    public function __construct(
        protected LogService $logService
    ) {}

    /**
     * Handle an incoming request. Only log in terminate() after response is ready.
     */
    public function handle(Request $request, Closure $next): Response
    {
        return $next($request);
    }

    /**
     * Log non-GET API requests after response has been sent.
     * Skips auth paths that are already logged by AuthRepo (login, logout, register) to avoid duplicate entries.
     */
    public function terminate(Request $request, Response $response): void
    {
        if (! $request->is('api/*')) {
            return;
        }
        $method = strtoupper($request->method());
        if ($method === 'GET' || $method === 'HEAD') {
            return;
        }

        $path = $request->path();
        if ($request->routeIs('designer.terms.accept')
            || preg_match('#api/[^/]+/v1/auth/(login|logout|register)(?:/|$)#', $path)) {
            return;
        }

        $status = $response->getStatusCode();
        $payload = $this->logService->payloadFromRequest($request, $status);
        $this->logService->log($payload);
    }
}
