<?php

namespace Modules\Website\SEO\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateSeoRedirectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && (auth()->user()->can('seo.redirects.update'));
    }

    public function rules(): array
    {
        return [
            'old_url' => ['sometimes', 'string', 'max:500'],
            'new_url' => ['sometimes', 'string', 'max:500'],
            'code' => ['sometimes', 'integer', Rule::in([301, 302, 307, 308])],
        ];
    }
}
