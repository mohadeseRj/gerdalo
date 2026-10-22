<?php

namespace Modules\Auth\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Auth\Support\PermissionCatalog;

class UpdateRoleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && auth()->user()->can('access.roles.update');
    }

    public function rules(): array
    {
        $id = (int) $this->route('id');

        return [
            'name' => [
                'nullable',
                'string',
                'max:125',
                'regex:/^[a-z0-9\-]+$/',
                Rule::unique('roles', 'name')
                    ->where(fn ($q) => $q->where('guard_name', PermissionCatalog::GUARD))
                    ->ignore($id),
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
