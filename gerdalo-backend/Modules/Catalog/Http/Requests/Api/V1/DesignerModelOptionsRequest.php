<?php

namespace Modules\Catalog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class DesignerModelOptionsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return ['product_type' => ['required', 'string', Rule::exists('designer_product_types', 'product_type')],
            'design_factor' => 'sometimes|integer|between:0,1000'];
    }
}
