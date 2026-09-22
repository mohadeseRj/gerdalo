<?php

namespace Modules\Website\SEO\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class UpdateSeoStaticPageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && auth()->user()->type === 'website_editor';
    }

    public function rules(): array
    {
        return [
            'seo_title' => ['nullable', 'string', 'max:255'],
            'seo_description' => ['nullable', 'string', 'max:500'],
            'is_indexable' => ['sometimes', 'boolean'],
            'canonical_url' => ['nullable', 'string', 'max:500'],
            'include_sitename' => ['sometimes', 'boolean'],
        ];
    }
}
