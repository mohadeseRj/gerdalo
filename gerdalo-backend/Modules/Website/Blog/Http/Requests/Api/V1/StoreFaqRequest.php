<?php

namespace Modules\Website\Blog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class StoreFaqRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && (auth()->user()->can('blog.posts.update'));
    }

    public function rules(): array
    {
        return [
            'type' => ['required', 'string', 'max:50'],
            'entity_id' => ['nullable', 'integer'],
            'title' => ['required', 'string', 'max:255'],
            'body' => ['nullable', 'string'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ];
    }
}

