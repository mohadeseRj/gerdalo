<?php

namespace Modules\Auth\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Modules\Users\Models\User;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
            'phone' => ['required', 'string', 'regex:/^(\+?\d{8,15}|0\d{9,14})$/', 'max:20', 'unique:users,phone'],
            'password' => [
                'required',
                'string',
                'confirmed',
                Password::min(8)->letters()->numbers(),
            ],
            'type' => ['required', 'string', Rule::in([User::TYPE_CUSTOMER, User::TYPE_DESIGNER])],
        ];
    }

    public function messages(): array
    {
        return [
            'phone.regex' => 'The phone number must be a valid phone number format.',
            'phone.unique' => 'This phone number is already registered.',
            'type.in' => 'Invalid account type.',
        ];
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('phone')) {
            $this->merge([
                'phone' => preg_replace('/[^\d+]/', '', (string) $this->input('phone')),
            ]);
        }

        if ($this->has('type')) {
            $this->merge([
                'type' => strtolower(trim((string) $this->input('type'))),
            ]);
        }
    }
}
