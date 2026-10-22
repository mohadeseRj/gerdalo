<?php

namespace Modules\Auth\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Auth\Support\PermissionCatalog;

class StoreRoleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && auth()->user()->can('access.roles.create');
    }

    public function rules(): array
    {
        return [
            'name' => [
                'nullable',
                'string',
                'max:125',
                'regex:/^[a-z0-9\-]+$/',
                Rule::unique('roles', 'name')->where(fn ($q) => $q->where('guard_name', PermissionCatalog::GUARD)),
            ],
            'display_name' => 'required|string|max:190',
            'description' => 'nullable|string|max:2000',
            'permission_ids' => 'nullable|array',
            'permission_ids.*' => [
                'integer',
                Rule::exists('permissions', 'id')->where(fn ($q) => $q->where('guard_name', PermissionCatalog::GUARD)),
            ],
        ];
    }
}
