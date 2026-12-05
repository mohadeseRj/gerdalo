<?php

namespace Modules\Website\Blog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class StoreBlogRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('blog.posts.create')
            && (!$this->filled('published_at') || $this->user()->can('blog.posts.publish'));
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:255'],
            'locale' => ['sometimes', 'required', 'in:fa,en'],
            'slug' => ['nullable', 'string', 'max:255', 'unique:blogs,slug'],
            'summary' => ['nullable', 'string', 'max:500'],
            'blog_category_id' => ['required', 'integer', 'exists:blog_categories,id'],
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
