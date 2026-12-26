<?php

namespace Modules\Auth\Repositories;

use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Modules\Auth\Models\Permission;
use Modules\Auth\Models\Role;
use Modules\Auth\Support\PermissionCatalog;

class PermissionRepo
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        try {
            $search = trim((string) $request->get('search', ''));

            $query = Permission::query()
                ->where('guard_name', PermissionCatalog::GUARD)
                ->withCount('roles')
                ->orderBy('group')
                ->orderBy('display_name');

            if ($search !== '') {
                $query->where(function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('display_name', 'like', "%{$search}%")
                        ->orWhere('description', 'like', "%{$search}%")
                        ->orWhere('group', 'like', "%{$search}%");
                });
            }

            $permissions = $query->get();

            $grouped = $permissions
                ->groupBy('group')
                ->map(fn ($items, $group) => [
                    'group' => $group,
                    'permissions' => $items->sortBy(fn ($item) => array_search(
                        str($item->name)->afterLast('.')->toString(), array_keys(\Modules\Auth\Support\PanelPermissions::ACTIONS), true
                    ))->map(fn (Permission $permission) => $this->formatPermission($permission))->values()->all(),
                ])
                ->values()
                ->all();

            return $this->successResponse([
                'groups' => $grouped,
                'total' => $permissions->count(),
            ], 'SUCCESS', 'Permissions retrieved successfully');
        } catch (\Exception $e) {
            Log::error('Permission index: '.$e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve permissions', 500);
        }
    }

    public function show(int $id): JsonResponse
    {
        try {
            $permission = Permission::query()
                ->where('guard_name', PermissionCatalog::GUARD)
                ->with(['roles' => fn ($q) => $q->orderBy('display_name')])
                ->withCount('roles')
                ->find($id);

            if (! $permission) {
                return $this->errorResponse('NOT_FOUND', 'Permission not found', 404);
            }

            $data = $this->formatPermission($permission);
            $data['roles'] = $permission->roles->map(fn (Role $role) => [
                'id' => $role->id,
                'name' => $role->name,
                'display_name' => $role->display_name,
                'description' => $role->description,
            ])->values()->all();

            return $this->successResponse($data, 'SUCCESS', 'Permission retrieved successfully');
        } catch (\Exception $e) {
            Log::error('Permission show: '.$e->getMessage(), ['id' => $id]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve permission', 500);
        }
    }

    protected function formatPermission(Permission $permission): array
    {
        return [
            'id' => $permission->id,
            'name' => $permission->name,
            'display_name' => $permission->display_name,
            'group' => $permission->group,
            'description' => $permission->description,
            'guard_name' => $permission->guard_name,
            'roles_count' => $permission->roles_count ?? $permission->roles->count(),
            'created_at' => $permission->created_at?->toIso8601String(),
            'updated_at' => $permission->updated_at?->toIso8601String(),
        ];
    }
}
