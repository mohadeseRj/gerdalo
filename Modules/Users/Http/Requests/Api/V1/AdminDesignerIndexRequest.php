<?php

namespace Modules\Users\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Users\Support\DesignerAccess;

final class AdminDesignerIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(DesignerAccess::STATUSES)],
            'page' => ['sometimes', 'integer', 'min:1'],
        ];
    }
}
