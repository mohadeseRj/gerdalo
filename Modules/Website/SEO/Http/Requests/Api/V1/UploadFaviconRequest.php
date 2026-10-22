<?php

namespace Modules\Website\SEO\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class UploadFaviconRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && (auth()->user()->can('seo.settings.update'));
    }

    public function rules(): array
    {
        return [
            'favicon' => ['required', 'file', 'mimes:jpeg,jpg,png,gif,webp,ico', 'max:2048'],
        ];
    }
}
