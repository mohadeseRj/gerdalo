<?php

namespace Modules\Website\Blog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class UploadBlogInlineImageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && (auth()->user()->can('blog.posts.create') || auth()->user()->can('blog.posts.update'));
    }

    public function rules(): array
    {
        return [
            'image' => ['required', 'image', 'mimes:jpeg,jpg,png,gif,webp', 'max:10240'],
        ];
    }
}
