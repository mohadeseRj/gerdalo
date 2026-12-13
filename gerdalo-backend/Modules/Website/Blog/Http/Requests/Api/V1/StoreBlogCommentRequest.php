<?php

namespace Modules\Website\Blog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class StoreBlogCommentRequest extends FormRequest
{
    public const HONEYPOT_FIELD = 'website_url';

    public const MAX_BODY_LENGTH = 10000;

    public function authorize(): bool
    {
        if (! $this->bearerToken()) {
            return true;
        }

        $user = $this->user('api');
        abort_unless($user, 401);

        return $user->is_active;
    }

    public function rules(): array
    {
        return [
            'blog_id' => ['required', 'integer', 'exists:blogs,id'],
            'parent_id' => [
                'nullable',
                'integer',
                'exists:blog_comments,id',
            ],
            'name' => ['required', 'string', 'max:100'],
            'email' => [
                'nullable',
                'string',
                'max:255',
                'email:filter',
                'regex:/^[^@\s]+@[^@\s]+\.[^@\s]+$/',
            ],
            'body' => ['required', 'string', 'max:' . self::MAX_BODY_LENGTH],
            self::HONEYPOT_FIELD => ['nullable', 'string', 'max:0'],
        ];
    }

    protected function prepareForValidation(): void
    {
        if ($this->input('email') === '') {
            $this->merge(['email' => null]);
        }
    }

    public function messages(): array
    {
        return [
            'email.regex' => 'Please provide a valid email address with a proper domain.',
            'email.email' => 'Please provide a valid email address with a proper domain.',
        ];
    }

    protected function passedValidation(): void
    {
        if ($this->filled(self::HONEYPOT_FIELD)) {
            abort(422, 'Invalid submission.');
        }
    }
}
