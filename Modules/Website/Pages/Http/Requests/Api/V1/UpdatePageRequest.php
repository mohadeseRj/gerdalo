<?php

namespace Modules\Website\Pages\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && auth()->user()->type === 'website_editor';
    }

    public function rules(): array
    {
        return [
            'title' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:500'],
            'body' => ['nullable', 'string'],
            'photo_id' => ['nullable', 'integer', 'exists:media,id'],
            'meta' => ['nullable', 'array'],
            'meta.email' => ['nullable', 'string', 'max:255'],
            'meta.phone' => ['nullable', 'string', 'max:100'],
            'meta.address' => ['nullable', 'string', 'max:500'],
            'meta.linkedin' => ['nullable', 'string', 'max:500'],
        ];
    }
}
