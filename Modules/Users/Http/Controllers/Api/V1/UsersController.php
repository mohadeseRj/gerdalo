<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\BaseApiController;
use Illuminate\Http\JsonResponse;
use Modules\Users\Http\Requests\UsersRequest;
use Modules\Users\Repositories\UsersRepo;

class UsersController extends BaseApiController
{
    /**
     * Example index method
     */
    public function index(UsersRepo $repo): JsonResponse
    {
        $data = $repo->getAll();
        
        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    /**
     * Example store method
     */
    public function store(UsersRequest $request, UsersRepo $repo): JsonResponse
    {
        $data = $repo->create($request->validated());
        
        return response()->json([
            'success' => true,
            'message' => 'Users created successfully',
            'data' => $data,
        ], 201);
    }

    /**
     * Example show method
     */
    public function show(int $id, UsersRepo $repo): JsonResponse
    {
        $data = $repo->findById($id);
        
        if (!$data) {
            return response()->json([
                'success' => false,
                'message' => 'Users not found',
            ], 404);
        }
        
        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    /**
     * List user levels (for webmasters).
     */
    public function userLevels(UsersRepo $repo): JsonResponse
    {
        $data = $repo->getUserLevels();

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }
}
