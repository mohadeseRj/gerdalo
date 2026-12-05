<?php

namespace Modules\Website\SEO\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class SaveSeoOverrideRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && (auth()->user()->can('seo.data.update'));
    }

    public function rules(): array
    {
        return [
            'seo_title' => ['nullable', 'string', 'max:255'],
            'seo_description' => ['nullable', 'string', 'max:500'],
            'is_indexable' => ['sometimes', 'boolean'],
            'canonical_url' => ['nullable', 'string', 'max:500'],
            'og_title' => ['nullable', 'string', 'max:255'],
            'og_description' => ['nullable', 'string', 'max:500'],
            'og_image' => ['nullable', 'url:http,https', 'max:500'],
            'og_url' => ['nullable', 'url:http,https', 'max:500'],
            'og_type' => ['nullable', 'in:article,website'],
            'include_sitename' => ['sometimes', 'boolean'],
        ];
    }
}
