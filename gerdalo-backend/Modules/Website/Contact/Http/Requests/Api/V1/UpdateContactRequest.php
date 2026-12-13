<?php

namespace Modules\Website\Contact\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class UpdateContactRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && (auth()->user()->can('contact.update'));
    }

    public function rules(): array
    {
        return [
            'read_at' => ['nullable', 'boolean'],
            'replied_at' => ['nullable', 'boolean'],
            'admin_notes' => ['nullable', 'string', 'max:5000'],
        ];
    }
}
