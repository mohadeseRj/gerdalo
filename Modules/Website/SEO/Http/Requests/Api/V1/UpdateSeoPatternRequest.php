<?php

namespace Modules\Website\SEO\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class UpdateSeoPatternRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && auth()->user()->type === 'website_editor';
    }

    public function rules(): array
    {
        return [
            'seo_title_pattern' => ['nullable', 'string', 'max:255'],
            'seo_description_pattern' => ['nullable', 'string', 'max:500'],
            'is_indexable' => ['sometimes', 'boolean'],
            'canonical_url_pattern' => ['nullable', 'string', 'max:500'],
            'include_sitename' => ['sometimes', 'boolean'],
        ];
    }
}
