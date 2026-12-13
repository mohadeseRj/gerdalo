<?php

namespace Modules\Catalog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

final class TaxonomyProductChoicesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'designer_id' => ['sometimes', 'integer', 'min:1'],
            'q' => ['sometimes', 'nullable', 'string', 'max:200'],
        ];
    }
}
