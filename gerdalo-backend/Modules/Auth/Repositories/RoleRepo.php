<?php

namespace Modules\Auth\Repositories;

use App\Traits\ApiResponse;
use App\Traits\PaginationResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Modules\Auth\Models\Permission;
use Modules\Auth\Models\Role;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Log\Services\LogService;

class RoleRepo
{
    use ApiResponse, PaginationResponse;

    public function __construct(
        protected LogService $logService
    ) {}

    public function index(Request $request): JsonResponse
    {
        try {
            $perPage = $this->getPerPage($request->get('per_page'));
            $search = trim((string) $request->get('search', ''));

            $query = Role::query()
                ->where('guard_name', PermissionCatalog::GUARD)
                ->withCount('permissions')
                ->with(['permissions' => fn ($q) => $q->orderBy('group')->orderBy('display_name')]);

            if (! PermissionCatalog::viewerIsSuperAdmin()) {
                $query->where('name', '!=', PermissionCatalog::SUPER_ADMIN_ROLE);
            }

            if ($search !== '') {
                $query->where(function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('display_name', 'like', "%{$search}%")
                        ->orWhere('description', 'like', "%{$search}%");
                });
            }

            $roles = $query->orderBy('display_name')->paginate($perPage);
            $roles->getCollection()->transform(fn (Role $role) => $this->formatRole($role));

            return $this->paginatedResponse($roles, 'SUCCESS', 'Roles retrieved successfully');
        } catch (\Exception $e) {
            Log::error('Role index: '.$e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve roles', 500);
        }
    }

    public function store(Request $request): JsonResponse
    {
        try {
            $role = DB::transaction(function () use ($request) {
                $name = $request->input('name') ?: Str::slug($request->input('display_name'));
                if ($name === '') {
                    $name = 'role-'.Str::lower(Str::random(8));
                }

                $role = Role::create([
                    'name' => $name,
                    'guard_name' => PermissionCatalog::GUARD,
                    'display_name' => $request->input('display_name'),
                    'description' => $request->input('description'),
                ]);

                $permissionIds = $request->input('permission_ids', []);
                if (! empty($permissionIds)) {
                    $permissions = Permission::query()
                        ->where('guard_name', PermissionCatalog::GUARD)
                        ->whereIn('id', $permissionIds)
                        ->get();
                    $role->syncPermissions($permissions);
                }

                \Modules\Log\Services\LogService::audit($request->user(), 'role', 'role.created', [
                    'changes' => [['field' => 'permissions', 'from' => [], 'to' => $role->permissions()->pluck('name')->all()]],
                ], 'role', $role->id);
                return $role->load(['permissions' => fn ($q) => $q->orderBy('group')->orderBy('display_name')]);
            });

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'role',
                'action' => 'role.created',
                'description' => 'Role created',
                'subject_type' => 'role',
                'subject_id' => $role->id,
                'request_method' => 'POST',
                'request_path' => request()?->path() ? '/'.ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 201,
            ]);

            return $this->successResponse($this->formatRole($role), 'SUCCESS', 'Role created successfully', 201);
        } catch (\Exception $e) {
            Log::error('Role store: '.$e->getMessage());

            return $this->errorResponse('CREATION_FAILED', 'Failed to create role: '.$e->getMessage(), 500);
        }
    }

    public function show(int $id): JsonResponse
    {
        try {
            $role = Role::query()
                ->where('guard_name', PermissionCatalog::GUARD)
                ->with(['permissions' => fn ($q) => $q->orderBy('group')->orderBy('display_name')])
                ->withCount('permissions')
                ->find($id);

            if (! $role || $this->isHiddenSuperAdminRole($role)) {
                return $this->errorResponse('NOT_FOUND', 'Role not found', 404);
            }

            return $this->successResponse($this->formatRole($role), 'SUCCESS', 'Role retrieved successfully');
        } catch (\Exception $e) {
            Log::error('Role show: '.$e->getMessage(), ['id' => $id]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve role', 500);
        }
    }

    public function update(Request $request, int $id): JsonResponse
    {
        try {
            $role = Role::query()
                ->where('guard_name', PermissionCatalog::GUARD)
                ->find($id);

            if (! $role || $this->isHiddenSuperAdminRole($role)) {
                return $this->errorResponse('NOT_FOUND', 'Role not found', 404);
            }

            if ($role->name === PermissionCatalog::SUPER_ADMIN_ROLE) {
                return $this->errorResponse('PROTECTED_ROLE', 'نقش مدیرکل قابل تغییر نیست.', 403);
            }
            DB::transaction(function () use ($request, $role) {
                $data = [
                    'display_name' => $request->input('display_name', $role->display_name),
                    'description' => $request->has('description') ? $request->input('description') : $role->description,
                ];

                if ($request->filled('name') && $role->name !== PermissionCatalog::SUPER_ADMIN_ROLE) {
                    $data['name'] = $request->input('name');
                }

                $role->update($data);

                if ($request->has('permission_ids')) {
                    $permissions = Permission::query()
                        ->where('guard_name', PermissionCatalog::GUARD)
                        ->whereIn('id', $request->input('permission_ids', []))
                        ->get();
                    $before = $role->permissions()->pluck('name')->sort()->values()->all();
                    $role->syncPermissions($permissions);
                    $after = $permissions->pluck('name')->sort()->values()->all();
                    if ($before !== $after) {
                        \Modules\Log\Services\LogService::audit($request->user(), 'role', 'permissions.updated', [
                            'changes' => [['field' => 'permissions', 'from' => $before, 'to' => $after]],
                        ], 'role', $role->id);
                    }
                }
            });

            $role->load(['permissions' => fn ($q) => $q->orderBy('group')->orderBy('display_name')]);
            $role->loadCount('permissions');

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'role',
                'action' => 'role.updated',
                'description' => 'Role updated',
                'subject_type' => 'role',
                'subject_id' => $role->id,
                'request_method' => 'PUT',
                'request_path' => request()?->path() ? '/'.ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse($this->formatRole($role), 'SUCCESS', 'Role updated successfully');
        } catch (\Exception $e) {
            Log::error('Role update: '.$e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPDATE_FAILED', 'Failed to update role: '.$e->getMessage(), 500);
        }
    }

    public function destroy(int $id): JsonResponse
    {
        try {
            $role = Role::query()
                ->where('guard_name', PermissionCatalog::GUARD)
                ->find($id);

            if (! $role) {
                return $this->errorResponse('NOT_FOUND', 'Role not found', 404);
            }

            if ($this->isHiddenSuperAdminRole($role)) {
                return $this->errorResponse('NOT_FOUND', 'Role not found', 404);
            }

            if ($role->name === PermissionCatalog::SUPER_ADMIN_ROLE) {
                return $this->errorResponse('PROTECTED_ROLE', 'The Super Admin role cannot be deleted', 400);
            }

            DB::transaction(function () use ($role) {
                \Modules\Log\Services\LogService::audit(auth()->user(), 'role', 'role.deleted', [
                    'changes' => [['field' => 'permissions', 'from' => $role->permissions()->pluck('name')->all(), 'to' => []]],
                ], 'role', $role->id);
                $role->delete();
            });

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'role',
                'action' => 'role.deleted',
                'description' => 'Role deleted',
                'subject_type' => 'role',
                'subject_id' => $id,
                'request_method' => 'DELETE',
                'request_path' => request()?->path() ? '/'.ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse(null, 'SUCCESS', 'Role deleted successfully');
        } catch (\Exception $e) {
            Log::error('Role destroy: '.$e->getMessage(), ['id' => $id]);

            return $this->errorResponse('DELETE_FAILED', 'Failed to delete role', 500);
        }
    }

    protected function isHiddenSuperAdminRole(Role $role): bool
    {
        return $role->name === PermissionCatalog::SUPER_ADMIN_ROLE
            && ! PermissionCatalog::viewerIsSuperAdmin();
    }

    protected function formatRole(Role $role): array
    {
        return [
            'id' => $role->id,
            'name' => $role->name,
            'display_name' => $role->display_name,
            'description' => $role->description,
            'guard_name' => $role->guard_name,
            'permissions_count' => $role->permissions_count ?? $role->permissions->count(),
            'permission_ids' => $role->permissions->pluck('id')->map(fn ($id) => (int) $id)->values()->all(),
            'permissions' => $role->permissions->map(fn (Permission $permission) => [
                'id' => $permission->id,
                'name' => $permission->name,
                'display_name' => $permission->display_name,
                'group' => $permission->group,
                'description' => $permission->description,
            ])->values()->all(),
            'created_at' => $role->created_at?->toIso8601String(),
            'updated_at' => $role->updated_at?->toIso8601String(),
        ];
    }
}
