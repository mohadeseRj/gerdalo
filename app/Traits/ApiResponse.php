<?php

namespace App\Traits;

use Illuminate\Http\JsonResponse;

trait ApiResponse
{
    /**
     * Return a success response
     *
     * @param  mixed  $data  The data to be returned
     * @param  string  $code  The success code (default: SUCCESS)
     * @param  string  $message  The success message
     * @param  int  $statusCode  HTTP status code (default: 200)
     * @return JsonResponse
     */
    protected function successResponse(
        mixed $data = null,
        string $code = 'SUCCESS',
        string $message = 'Operation completed successfully',
        int $statusCode = 200
    ): JsonResponse {
        $response = [
            'success' => true,
            'code' => $code,
            'message' => $message,
        ];

        if ($data !== null) {
            $response['data'] = $data;
        }

        return response()->json($response, $statusCode);
    }

    /**
     * Return an error response
     *
     * @param  string  $code  The error code
     * @param  string  $message  The error message
     * @param  int  $statusCode  HTTP status code (default: 400)
     * @param  mixed  $errors  Additional error details (optional)
     * @return JsonResponse
     */
    protected function errorResponse(
        string $code,
        string $message,
        int $statusCode = 400,
        mixed $errors = null
    ): JsonResponse {
        $response = [
            'success' => false,
            'code' => $code,
            'message' => $message,
        ];

        if ($errors !== null) {
            $response['errors'] = $errors;
        }

        return response()->json($response, $statusCode);
    }
}
