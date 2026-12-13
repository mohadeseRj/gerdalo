<?php

namespace Modules\Website\SEO\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateSeoSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && (auth()->user()->can('seo.settings.update'));
    }

    public function rules(): array
    {
        return [
            'sitename' => ['nullable', 'string', 'max:255'],
            'sitename_separator' => ['nullable', 'string', 'max:20'],
            'sitename_position' => ['nullable', 'string', Rule::in(['no', 'beginning', 'end'])],
            'site_description' => ['nullable', 'string', 'max:1000'],
            'default_indexable' => ['nullable', 'boolean'],
            'robots_txt' => ['nullable', 'string', 'max:10000'],
            'theme_colors' => ['nullable', 'array'],
            'theme_colors.*' => ['nullable', 'string', 'regex:/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/'],
            'text_direction' => ['nullable', 'string', Rule::in(['ltr', 'rtl'])],
        ];
    }
}
