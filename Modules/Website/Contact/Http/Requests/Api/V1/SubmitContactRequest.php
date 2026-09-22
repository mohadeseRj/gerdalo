<?php

namespace Modules\Website\Contact\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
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
            'email' => ['required', 'email', 'max:255'],
            'body' => ['required', 'string', 'max:' . ContactRepo::getMaxBodyLength()],
            'company_name' => ['nullable', 'string', 'max:255'],
            'phone_number' => ['nullable', 'string', 'max:50'],
            self::HONEYPOT_FIELD => ['nullable', 'string', 'max:0'],
        ];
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
