<?php

namespace Modules\Website\Contact\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;
use Modules\Website\Contact\Repositories\ContactRepo;

class SubmitContactRequest extends FormRequest
{
    /**
     * Honeypot field name – must be empty (bots often fill all fields).
     */
    public const HONEYPOT_FIELD = 'website_url';

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:200'],
            'email' => ['nullable', 'email', 'max:255', 'required_without:phone_number'],
            'body' => ['required', 'string', 'max:' . ContactRepo::getMaxBodyLength()],
            'company_name' => ['nullable', 'string', 'max:255'],
            'phone_number' => ['nullable', 'string', 'max:50', 'required_without:email'],
            'order_number' => ['nullable', 'integer', 'min:1'],
            'designer' => ['nullable', 'string', 'max:191'],
            self::HONEYPOT_FIELD => ['nullable', 'string', 'max:0'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $email = trim((string) $this->input('email', ''));
            $phone = trim((string) $this->input('phone_number', ''));

            if ($email === '' && $phone === '') {
                $validator->errors()->add('email', 'Please provide an email or phone number.');
            }
        });
    }

    /**
     * Honeypot: reject if bot filled the hidden field.
     */
    protected function passedValidation(): void
    {
        if ($this->filled(self::HONEYPOT_FIELD)) {
            abort(422, 'Invalid submission.');
        }
    }
}
