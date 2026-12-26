<?php

namespace Modules\Log\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Modules\Log\Models\LogEntry;
use Modules\Users\Models\User;

class LogService
{
    /** A transactional mutation must fail when its audit record cannot be written. */
    public static function audit(
        User $actor,
        string $category,
        string $action,
        array $meta,
        ?string $subjectType = null,
        ?int $subjectId = null,
    ): LogEntry {
        $entry = [
            'type' => 'audit', 'category' => $category, 'action' => $action,
            'actor_id' => $actor->id, 'actor_type' => 'user', 'user_type' => $actor->type,
            'status' => 'success', 'meta' => $meta,
            'actor_name' => trim($actor->first_name.' '.$actor->last_name) ?: '#'.$actor->id,
        ];
        if ($subjectType !== null) {
            $entry['subject_type'] = $subjectType;
            $entry['subject_id'] = $subjectId;
        }

        return LogEntry::create($entry);
    }

    /**
     * Write a log entry. All parameters are optional; pass only what applies.
     *
     * @param  array{type?: string, category?: string, action?: string, description?: string, actor_id?: int|null, actor_type?: string|null, user_type?: string|null, subject_type?: string|null, subject_id?: int|null, request_method?: string|null, request_path?: string|null, request_route_name?: string|null, ip?: string|null, user_agent?: string|null, status?: string|null, http_status?: int|null, meta?: array|null}  $payload
     */
    public function log(array $payload): ?LogEntry
    {
        $data = [
            'type' => $payload['type'] ?? 'api_request',
            'category' => $payload['category'] ?? 'general',
            'action' => $payload['action'] ?? 'unknown',
            'description' => $payload['description'] ?? null,
            'actor_id' => $payload['actor_id'] ?? (Auth::id()),
            'actor_type' => $payload['actor_type'] ?? (Auth::check() ? 'user' : null),
            'user_type' => $payload['user_type'] ?? (Auth::check() ? Auth::user()?->type : null),
            'subject_type' => $payload['subject_type'] ?? null,
            'subject_id' => $payload['subject_id'] ?? null,
            'request_method' => $payload['request_method'] ?? null,
            'request_path' => $payload['request_path'] ?? null,
            'request_route_name' => $payload['request_route_name'] ?? null,
            'ip' => $payload['ip'] ?? null,
            'user_agent' => $payload['user_agent'] ?? null,
            'status' => $payload['status'] ?? 'success',
            'http_status' => $payload['http_status'] ?? null,
            'meta' => $payload['meta'] ?? null,
        ];

        try {
            return LogEntry::create($data);
        } catch (\Throwable $e) {
            report($e);
            return null;
        }
    }

    /**
     * Build payload from current request (for middleware). Use after response to capture status.
     */
    public function payloadFromRequest(Request $request, ?int $httpStatus = null): array
    {
        $route = $request->route();
        $user = Auth::user();

        $path = $request->path();
        $category = $this->inferCategoryFromPath($path);
        $action = $this->inferActionFromRequest($request);
        return [
            'type' => 'api_request',
            'category' => $category,
            'action' => $action,
            'description' => $this->inferDescriptionFromRequest($request, $category, $action),
            'actor_id' => $user?->id,
            'actor_type' => $user ? 'user' : null,
            'user_type' => $user?->type,
            'request_method' => $request->method(),
            'request_path' => '/' . ltrim($request->path(), '/'),
            'request_route_name' => $route?->getName(),
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'status' => $httpStatus >= 200 && $httpStatus < 300 ? 'success' : 'failure',
            'http_status' => $httpStatus,
        ];
    }

    /**
     * Build meta.changes array for updates: [ ['field' => x, 'from' => a, 'to' => b], ... ]
     * Excludes sensitive keys and optionally truncates large values.
     *
     * @param  array<string, mixed>  $old  Original attributes (e.g. from DB)
     * @param  array<string, mixed>  $new  New attributes (e.g. from request)
     * @param  array<int, string>  $excludeKeys  Keys to never log (e.g. password)
     * @return array<int, array{field: string, from: mixed, to: mixed}>
     */
    public function buildChangesMeta(array $old, array $new, array $excludeKeys = ['password', 'password_confirmation']): array
    {
        $changes = [];
        foreach ($new as $key => $toValue) {
            if (in_array($key, $excludeKeys, true)) {
                continue;
            }
            $fromValue = $old[$key] ?? null;
            if ($fromValue === $toValue) {
                continue;
            }
            if (in_array($key, $excludeKeys, true)) {
                $fromValue = '[redacted]';
                $toValue = '[redacted]';
            }
            $changes[] = ['field' => $key, 'from' => $fromValue, 'to' => $toValue];
        }
        return $changes;
    }

    private function inferCategoryFromPath(string $path): string
    {
        if (str_contains($path, 'auth')) {
            return 'auth';
        }
        if (str_contains($path, 'webmaster')) {
            if (str_contains($path, 'counterparties')) {
                return 'counterparty';
            }
            if (str_contains($path, 'users') || str_contains($path, 'webmasters')) {
                return str_contains($path, 'webmasters') ? 'webmaster' : 'user';
            }
            if (str_contains($path, 'help-manual')) {
                return 'help_manual';
            }
            if (str_contains($path, 'master-data')) {
                return 'master_data';
            }
            return 'webmaster';
        }
        if (str_contains($path, 'website')) {
            return 'website';
        }
        return 'general';
    }

    private function inferActionFromRequest(Request $request): string
    {
        $method = strtolower($request->method());
        $path = $request->path();
        $segments = array_filter(explode('/', $path));
        $last = end($segments);

        if (str_contains($path, 'auth/login')) {
            return 'login';
        }
        if (str_contains($path, 'auth/logout')) {
            return 'logout';
        }
        if (str_contains($path, 'auth/register')) {
            return 'register';
        }

        if (is_numeric($last)) {
            $resource = prev($segments);
            if ($resource) {
                $resource = str_replace('-', '_', $resource);
                return $resource . '.' . ($method === 'delete' ? 'deleted' : 'updated');
            }
            return $method === 'delete' ? 'deleted' : 'updated';
        }
        if ($method === 'post') {
            $resource = $last ? str_replace('-', '_', $last) : null;
            return $resource ? $resource . '.created' : 'created';
        }
        return $method;
    }

    private function inferDescriptionFromRequest(Request $request, string $category, string $action): string
    {
        $path = preg_replace('#^api/[^/]+/v1#', '', $request->path());
        $path = trim($path, '/');
        if ($path === 'auth/login') {
            return 'Sign in request';
        }
        if ($path === 'auth/logout') {
            return 'Sign out request';
        }
        if ($path === 'auth/register') {
            return 'Registration request';
        }
        return $request->method() . ' ' . $path;
    }
}
