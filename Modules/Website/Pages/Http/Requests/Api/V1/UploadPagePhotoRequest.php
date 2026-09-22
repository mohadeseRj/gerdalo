<?php

namespace Modules\Website\Pages\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class UploadPagePhotoRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && auth()->user()->type === 'website_editor';
    }

    public function rules(): array
    {
        return [
            'photo' => ['required', 'image', 'mimes:jpeg,jpg,png,gif,webp', 'max:10240'],
        ];
    }
}
