<?php

namespace Modules\Website\WebsiteAdmin\Repositories;

use App\Traits\ApiResponse;
use App\Traits\PaginationResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Modules\Auth\Models\Role;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Log\Services\LogService;
use Modules\Media\Models\Media;
use Modules\Media\Services\ImageProcessingService;
use Modules\Users\Models\User;

class WebsiteAdminRepo
{
    use ApiResponse, PaginationResponse;

    protected ImageProcessingService $imageService;

    protected LogService $logService;

    public function __construct(ImageProcessingService $imageService, LogService $logService)
    {
        $this->imageService = $imageService;
        $this->logService = $logService;
    }

    public function index(Request $request): JsonResponse
    {
        try {
            $perPage = $this->getPerPage($request->get('per_page'));
            $search = $request->get('search');

            $query = User::admins()->with(['avatar', 'roles']);
            if (!app()->environment('local')) {
                $query->where(fn ($q) => $q->whereNull('email')->orWhere('email', '!=', \Modules\Auth\Support\PanelMobile::LOCAL_EMAIL));
            }

            if (! PermissionCatalog::viewerIsSuperAdmin()) {
                $query->whereDoesntHave('roles', function ($q) {
                    $q->where('name', PermissionCatalog::SUPER_ADMIN_ROLE)
                        ->where('guard_name', PermissionCatalog::GUARD);
                });
            }

            if ($search) {
                $search = trim($search);
                $query->where(function ($q) use ($search) {
                    $q->where('first_name', 'like', "%{$search}%")
                        ->orWhere('last_name', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            }

            $admins = $query->orderBy('created_at', 'desc')->paginate($perPage);
            $admins->getCollection()->transform(fn (User $user) => $this->formatAdmin($user));

            return $this->paginatedResponse($admins, 'SUCCESS', 'Website admins retrieved successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            Log::error('WebsiteAdmin index: ' . $e->getMessage());
            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve website admins', 500);
        }
    }

    public function store(Request $request): JsonResponse
    {
        try {
            $roleIds = $this->sanitizeAssignableRoleIds($request->input('role_ids', []));
            if ($roleIds instanceof JsonResponse) {
                return $roleIds;
            }

            $admin = DB::transaction(function () use ($request, $roleIds) {
                $this->lockSuperAdmins();
                if (\Modules\Auth\Support\PanelMobile::matches($request->phone)->exists()) {
                    throw \Illuminate\Validation\ValidationException::withMessages(['phone' => 'این شماره در دسترس نیست.']);
                }
                $admin = User::create([
                    'first_name' => $request->first_name,
                    'last_name' => $request->last_name,
                    'email' => $request->email,
                    'phone' => $request->phone,
                    'password' => $request->filled('password') ? Hash::make($request->password) : Hash::make(\Illuminate\Support\Str::random(64)),
                    'type' => User::TYPE_ADMIN,
                    'user_type' => User::USER_TYPE_ADMIN,
                    'user_level_id' => null,
                    'is_active' => $request->boolean('is_active', true),
                    'role_ids' => [],
                    'notes' => $request->notes,
                    'position' => $request->position,
                ]);

                if ($request->has('role_ids')) {
                    $admin->syncRoles($roleIds);
                }

                LogService::audit($request->user(), 'website_admin', 'admin.created', [
                    'changes' => [['field' => 'roles', 'from' => [], 'to' => $admin->roles()->pluck('name')->all()]],
                ], 'user', $admin->id);
                return $admin;
            });
            // $admin->sendEmailVerificationNotification();
            if ($admin->email) $admin->markEmailAsVerified();

            Log::info('Website admin created', ['id' => $admin->id, 'email' => $admin->email]);
            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'website_admin',
                'action' => 'website_admin.created',
                'description' => 'Website admin created',
                'subject_type' => 'user',
                'subject_id' => $admin->id,
                'request_method' => 'POST',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 201,
            ]);
            return $this->successResponse($this->formatAdmin($admin->fresh(['avatar', 'roles'])), 'SUCCESS', 'Website admin created successfully', 201);
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            Log::error('WebsiteAdmin store: ' . $e->getMessage());
            return $this->errorResponse('CREATION_FAILED', 'Failed to create website admin: ' . $e->getMessage(), 500);
        }
    }

    public function show(int $id): JsonResponse
    {
        try {
            $admin = User::admins()->with(['avatar', 'roles'])->find($id);
            if (! $admin || $this->isHiddenSuperAdmin($admin)) {
                return $this->errorResponse('NOT_FOUND', 'Website admin not found', 404);
            }
            return $this->successResponse($this->formatAdmin($admin), 'SUCCESS', 'Website admin retrieved successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            Log::error('WebsiteAdmin show: ' . $e->getMessage(), ['id' => $id]);
            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve website admin', 500);
        }
    }

    public function update(Request $request, int $id): JsonResponse
    {
        try {
            $admin = User::admins()->with('roles')->find($id);
            if (! $admin || $this->isHiddenSuperAdmin($admin)) {
                return $this->errorResponse('NOT_FOUND', 'Website admin not found', 404);
            }

            $roleIds = null;
            if ($request->has('role_ids')) {
                $roleIds = $this->sanitizeAssignableRoleIds($request->input('role_ids', []));
                if ($roleIds instanceof JsonResponse) {
                    return $roleIds;
                }
            }

            if ($admin->email === \Modules\Auth\Support\PanelMobile::LOCAL_EMAIL || (!$request->user()->hasRole('super-admin') && $roleIds !== null)) {
                return $this->errorResponse('FORBIDDEN', 'به این بخش دسترسی نداری', 403);
            }
            DB::transaction(function () use ($request, $admin, $roleIds) {
                $this->lockSuperAdmins();
                $admin->refresh();
                if (\Modules\Auth\Support\PanelMobile::matches($request->phone)->whereKeyNot($admin->id)->exists()) {
                    throw \Illuminate\Validation\ValidationException::withMessages(['phone' => 'این شماره در دسترس نیست.']);
                }
                $this->protectLastAdmin($admin, $request->boolean('is_active', $admin->is_active)
                    && ($roleIds === null || in_array(Role::findByName('super-admin', 'api')->id, $roleIds)));
                $oldPhone = $admin->phone;
                $data = [
                    'first_name' => $request->first_name,
                    'last_name' => $request->last_name,
                    'email' => $request->email,
                    'phone' => $request->phone,
                    'notes' => $request->notes,
                    'position' => $request->position,
                    'is_active' => $request->has('is_active') ? (bool) $request->is_active : $admin->is_active,
                ];
                if ($request->filled('password')) {
                    $data['password'] = Hash::make($request->password);
                }
                $admin->update($data);
                if ($request->filled('password') || $oldPhone !== $admin->phone || !$admin->is_active) {
                    DB::table('panel_sessions')->where('user_id', $admin->id)->delete();
                }
                if ($request->filled('password')) {
                    LogService::audit($request->user(), 'website_admin', 'password.reset', [
                        'changes' => [['field' => 'password', 'from' => '[redacted]', 'to' => '[redacted]']],
                    ], 'user', $admin->id);
                }

                if ($roleIds !== null) {
                    $before = $admin->roles()->pluck('name')->sort()->values()->all();
                    $admin->syncRoles($roleIds);
                    $after = $admin->roles()->pluck('name')->sort()->values()->all();
                    if ($before !== $after) {
                        LogService::audit($request->user(), 'website_admin', 'roles.updated', [
                            'changes' => [['field' => 'roles', 'from' => $before, 'to' => $after]],
                        ], 'user', $admin->id);
                    }
                }
            });

            Log::info('Website admin updated', ['id' => $id]);
            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'website_admin',
                'action' => 'website_admin.updated',
                'description' => 'Website admin updated',
                'subject_type' => 'user',
                'subject_id' => $admin->id,
                'request_method' => 'PUT',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);
            return $this->successResponse($this->formatAdmin($admin->fresh(['avatar', 'roles'])), 'SUCCESS', 'Website admin updated successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            Log::error('WebsiteAdmin update: ' . $e->getMessage(), ['id' => $id]);
            return $this->errorResponse('UPDATE_FAILED', 'Failed to update website admin: ' . $e->getMessage(), 500);
        }
    }

    public function destroy(int $id): JsonResponse
    {
        try {
            $admin = User::admins()->with('roles')->find($id);
            if (! $admin || $this->isHiddenSuperAdmin($admin)) {
                return $this->errorResponse('NOT_FOUND', 'Website admin not found', 404);
            }
            if (auth()->id() === (int) $id) {
                return $this->errorResponse('CANNOT_DELETE_SELF', 'Cannot delete your own account', 400);
            }
            DB::transaction(function () use ($admin) {
                $this->lockSuperAdmins();
                $admin->refresh();
                $this->protectLastAdmin($admin, false);
                DB::table('panel_sessions')->where('user_id', $admin->id)->delete();
                LogService::audit(auth()->user(), 'website_admin', 'admin.deleted', [
                    'changes' => [['field' => 'roles', 'from' => $admin->roles()->pluck('name')->all(), 'to' => []]],
                ], 'user', $admin->id);
                $admin->delete();
            });
            Log::info('Website admin deleted', ['id' => $id]);
            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'website_admin',
                'action' => 'website_admin.deleted',
                'description' => 'Website admin deleted',
                'subject_type' => 'user',
                'subject_id' => (int) $id,
                'request_method' => 'DELETE',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);
            return $this->successResponse(null, 'SUCCESS', 'Website admin deleted successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            Log::error('WebsiteAdmin destroy: ' . $e->getMessage(), ['id' => $id]);
            return $this->errorResponse('DELETE_FAILED', 'Failed to delete website admin', 500);
        }
    }

    private function lockSuperAdmins(): void
    {
        Role::where('name', 'super-admin')->where('guard_name', 'api')->lockForUpdate()->firstOrFail();
    }

    private function protectLastAdmin(User $admin, bool $retained): void
    {
        if (!$retained && $admin->hasRole('super-admin') && $admin->is_active) {
            $other = User::admins()->where('is_active', true)->whereKeyNot($admin->id)
                ->whereHas('roles', fn ($query) => $query->where('name', 'super-admin'))
                ->get()->contains(fn ($user) => \Modules\Auth\Support\PanelMobile::allowed($user)
                    && $user->email !== \Modules\Auth\Support\PanelMobile::LOCAL_EMAIL);
            if (!$other) {
                throw \Illuminate\Validation\ValidationException::withMessages(['role_ids' => 'آخرین مدیرکل قابل حذف یا غیرفعال‌سازی نیست.']);
            }
        }
    }

    protected function isHiddenSuperAdmin(User $admin): bool
    {
        return $admin->hasRole(PermissionCatalog::SUPER_ADMIN_ROLE)
            && ! PermissionCatalog::viewerIsSuperAdmin();
    }

    /**
     * @param  array<int|string>  $roleIds
     * @return array<int>|JsonResponse
     */
    protected function sanitizeAssignableRoleIds(array $roleIds): array|JsonResponse
    {
        $ids = array_values(array_unique(array_map('intval', $roleIds)));

        if (PermissionCatalog::viewerIsSuperAdmin() || $ids === []) {
            return $ids;
        }

        $superAdminRoleId = Role::findByName(
            PermissionCatalog::SUPER_ADMIN_ROLE,
            PermissionCatalog::GUARD
        )?->id;

        if ($superAdminRoleId !== null && in_array((int) $superAdminRoleId, $ids, true)) {
            return $this->errorResponse('FORBIDDEN', 'Cannot assign the Super Admin role', 403);
        }

        return $ids;
    }

    protected function formatAdmin(User $user): array
    {
        if (! $user->relationLoaded('roles')) {
            $user->load('roles');
        }

        $arr = $user->toArray();
        $arr['role_ids'] = $user->roles->pluck('id')->map(fn ($id) => (int) $id)->values()->all();
        $arr['roles'] = $user->roles->map(fn ($role) => [
            'id' => $role->id,
            'name' => $role->name,
            'display_name' => $role->display_name,
            'description' => $role->description,
        ])->values()->all();
        $arr['avatar'] = $user->getAvatarForApi();
        unset($arr['avatar_id'], $arr['password']);
        return $arr;
    }
}
