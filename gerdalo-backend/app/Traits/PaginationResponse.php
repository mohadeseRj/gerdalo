<?php

namespace App\Traits;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;

trait PaginationResponse
{
    /**
     * Format paginated response consistently
     *
     * @param LengthAwarePaginator $paginator
     * @param string $code
     * @param string $message
     * @param int $statusCode
     * @return JsonResponse
     */
    protected function paginatedResponse(
        LengthAwarePaginator $paginator,
        string $code = 'SUCCESS',
        string $message = 'Data retrieved successfully',
        int $statusCode = 200,
        array $extra = []
    ): JsonResponse {
        $data = [
            'current_page' => $paginator->currentPage(),
            'data' => $paginator->items(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
            'last_page' => $paginator->lastPage(),
            'from' => $paginator->firstItem(),
            'to' => $paginator->lastItem(),
            ...$extra,
        ];

        $response = [
            'success' => true,
            'code' => $code,
            'message' => $message,
            'data' => $data,
        ];

        return response()->json($response, $statusCode);
    }

    /**
     * Get validated per_page value
     *
     * @param mixed $perPage
     * @param int $default
     * @param int $max
     * @return int
     */
    protected function getPerPage($perPage = null, int $default = 15, int $max = 100): int
    {
        $perPage = $perPage ?? $default;
        return min(max((int) $perPage, 1), $max);
    }
}