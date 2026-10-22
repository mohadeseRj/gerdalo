<?php

namespace Modules\Website\Blog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Modules\Website\Blog\Models\BlogComment;
use Modules\Website\Blog\Repositories\BlogCommentRepo;

class UpdateBlogCommentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && (auth()->user()->can('blog.comments.moderate'));
    }

    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'max:100'],
            'last_name' => ['sometimes', 'nullable', 'string', 'max:100'],
            'email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'body' => ['sometimes', 'string', 'max:' . BlogCommentRepo::getMaxBodyLength()],
            'status' => ['sometimes', 'string', 'in:' . implode(',', [BlogComment::STATUS_PENDING, BlogComment::STATUS_APPROVED, BlogComment::STATUS_REJECTED])],
            'created_at' => ['sometimes', 'date'],
        ];
    }

    protected function prepareForValidation(): void
    {
        if ($this->exists('email') && ($this->input('email') === '' || ! is_string($this->input('email')))) {
            $this->merge(['email' => null]);
        }
        if ($this->exists('last_name') && ($this->input('last_name') === null || ! is_string($this->input('last_name')))) {
            $this->merge(['last_name' => '']);
        }
    }
}
