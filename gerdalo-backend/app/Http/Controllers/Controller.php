<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Pagination\LengthAwarePaginator;

abstract class Controller
{
    protected function panelData(mixed $data, int $status = 200, array $extra = []): JsonResponse
    {
        return response()->json(['data' => $data] + $extra, $status);
    }

    protected function panelPage(LengthAwarePaginator $page): JsonResponse
    {
        return response()->json($page);
    }

    protected function containsPattern(string $value): string
    {
        return '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $value).'%';
    }
}
