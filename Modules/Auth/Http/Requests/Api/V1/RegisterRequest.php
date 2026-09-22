<?php

namespace Modules\Auth\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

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
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'phone' => ['string', 'regex:/^[\+]?[1-9][\d]{0,15}$/', 'max:20'],
            'password' => [
                'required',
                'string',
                'confirmed',
                Password::min(8)->letters()->numbers(),
            ],
            'counterparty_id' => ['nullable', 'integer', 'exists:counterparties,id'],
            'counterparty_name' => ['nullable', 'string', 'max:255', 'required_without:counterparty_id'],
        ];
    }

    public function messages(): array
    {
        return [
            'phone.regex' => 'The phone number must be a valid phone number format (e.g., +1234567890 or 1234567890).',
            'phone.required' => 'The phone number field is required.',
            'counterparty_id.exists' => 'Selected counterparty does not exist.',
            'counterparty_name.required_without' => 'Counterparty name is required if counterparty is not selected from list.',
        ];
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('email')) {
            $this->merge([
                'email' => strtolower(trim((string) $this->input('email'))),
            ]);
        }

        if ($this->has('phone')) {
            $this->merge([
                'phone' => preg_replace('/[^\d+]/', '', (string) $this->input('phone')),
            ]);
        }
    }
}
