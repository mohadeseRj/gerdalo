<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;

class BaseApiController extends Controller
{
    /**
     * Resolve route parameter binding issue where {lang} parameter
     * gets confused with {id} parameter in Laravel routing
     *
     * @param string $paramValue The parameter value received
     * @param string $paramName The parameter name to look for in route parameters
     * @return string|int The resolved parameter value
     */
    protected function resolveRouteParameter(string $paramValue, string $paramName = 'id')
    {
        // If the parameter is already numeric, return it
        if (is_numeric($paramValue)) {
            return $paramValue;
        }

        // Get all route parameters
        $allParams = request()->route()->parameters();
        
        // If the parameter exists in route parameters and is numeric, use it
        if (isset($allParams[$paramName]) && is_numeric($allParams[$paramName])) {
            return $allParams[$paramName];
        }

        // Return original value if no resolution possible
        return $paramValue;
    }

    /**
     * Validate and return numeric ID or error response
     *
     * @param string $id The ID parameter to validate
     * @param string $paramName The parameter name for route resolution
     * @return int|JsonResponse Returns integer ID or JsonResponse error
     */
    protected function validateId(string $id, string $paramName = 'id')
    {
        $resolvedId = $this->resolveRouteParameter($id, $paramName);
        
        if (!is_numeric($resolvedId)) {
            return response()->json([
                'success' => false, 
                'code' => 'INVALID_ID', 
                'message' => 'Invalid ID parameter'
            ], 400);
        }

        return (int) $resolvedId;
    }

    /**
     * Helper method to handle ID validation and return error response if invalid
     *
     * @param string $id The ID to validate
     * @param string $paramName The parameter name
     * @return array Returns ['id' => int, 'error' => null] or ['id' => null, 'error' => JsonResponse]
     */
    protected function getValidatedId(string $id, string $paramName = 'id'): array
    {
        $result = $this->validateId($id, $paramName);
        
        if ($result instanceof JsonResponse) {
            return ['id' => null, 'error' => $result];
        }
        
        return ['id' => $result, 'error' => null];
    }
}