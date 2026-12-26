<?php

namespace Modules\Website\WebsiteAdmin\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateWebsiteAdminRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && auth()->user()->can('access.admins.update') && (!$this->filled('password') || auth()->user()->hasRole('super-admin'));
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['phone' => \Modules\Auth\Support\PanelMobile::normalize($this->input('phone'))]);
    }

    public function rules(): array
    {
        $id = (int) $this->route('id');

        return [
            'first_name' => 'required|string|max:100',
            'last_name' => 'required|string|max:100',
            'email' => ['nullable', 'email', 'max:190', Rule::unique('users', 'email')->ignore($id)],
            'phone' => ['required', 'string', function ($field, $phone, $fail) {
                if ($phone === \Modules\Auth\Support\PanelMobile::LOCAL ||
                    \Modules\Auth\Support\PanelMobile::matches($phone)->where('id', '!=', (int) $this->route('id'))->exists()) {
                    $fail('این شماره در دسترس نیست.');
                }
            }],
            'password' => 'nullable|string|min:8|max:72|confirmed|regex:/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/',
            'notes' => 'nullable|string|max:1000',
            'position' => 'nullable|string|max:100',
            'is_active' => 'nullable|boolean',
            'role_ids' => 'required|array|min:1',
            'role_ids.*' => ['integer', 'exists:roles,id'],
        ];
    }

    public function messages(): array
    {
        return [
            'first_name.required' => 'First name is required',
            'last_name.required' => 'Last name is required',
            'email.required' => 'Email is required',
            'email.email' => 'Please provide a valid email address',
            'email.unique' => 'This email is already registered',
            'password.min' => 'Password must be at least 8 characters',
            'password.confirmed' => 'Password confirmation does not match',
            'password.regex' => 'Password must contain at least one uppercase letter, one lowercase letter, and one number',
        ];
    }
}
