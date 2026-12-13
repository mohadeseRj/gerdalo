<?php

namespace Modules\Website\Blog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateBlogRequest extends FormRequest
{
    public function authorize(): bool
    {
        return auth()->check() && (auth()->user()->can('blog.posts.update'));
    }

    public function rules(): array
    {
        $id = (int) $this->route('id');

        return [
            'title' => ['sometimes', 'string', 'max:255'],
            'locale' => ['sometimes', 'required', 'in:fa,en'],
            'slug' => ['nullable', 'string', 'max:255', Rule::unique('blogs', 'slug')->ignore($id)],
            'summary' => ['nullable', 'string', 'max:500'],
            'blog_category_id' => ['sometimes', 'integer', 'exists:blog_categories,id'],
            'author_id' => ['nullable', 'integer', 'exists:blog_authors,id'],
            'blog_tag_ids' => ['nullable', 'array'],
            'blog_tag_ids.*' => ['integer', 'exists:blog_tags,id'],
            'published_at' => ['nullable', 'date'],
            'body' => ['nullable', 'string'],
            'photo' => ['nullable', 'image', 'mimes:jpeg,jpg,png,gif,webp', 'max:10240'],
            'photo_id' => ['nullable', 'integer', 'exists:media,id'],
            'related_blog_ids' => ['nullable', 'array'],
            'related_blog_ids.*' => ['integer', 'exists:blogs,id'],
            'product_ids' => ['sometimes', 'array', 'max:50'],
            'product_ids.*' => ['integer', 'distinct', 'exists:products,id'],
        ];
    }
}
