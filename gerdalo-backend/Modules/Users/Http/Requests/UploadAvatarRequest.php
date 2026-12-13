<?php

namespace Modules\Users\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UploadAvatarRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return auth()->check();
    }

    /**
     * Get the validation rules that apply to the request.
     */
    public function rules(): array
    {
        return [
            'avatar' => [
                'required',
                'image',
                'max:5120', // 5MB in KB
                'mimes:jpeg,jpg,png,gif,webp',
                'dimensions:min_width=100,min_height=100,max_width=4000,max_height=4000',
            ],
        ];
    }

    /**
     * Get custom messages for validator errors.
     */
    public function messages(): array
    {
        return [
            'avatar.required' => 'Please select an avatar image.',
            'avatar.image' => 'The file must be an image.',
            'avatar.max' => 'The avatar size must not exceed 5MB.',
            'avatar.mimes' => 'The avatar must be a JPEG, PNG, GIF, or WebP image.',
            'avatar.dimensions' => 'The avatar dimensions must be between 100x100 and 4000x4000 pixels.',
        ];
    }
}
