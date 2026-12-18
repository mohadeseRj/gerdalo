<?php

namespace Modules\Catalog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Catalog\Models\Design;

final class UploadDesignRequest extends FormRequest
{
    public ?Design $design = null;

    public function authorize(): bool
    {
        if ($this->route('design') !== null) {
            $this->design = Design::query()->ownedByDesigner($this->user()->id)->findOrFail($this->route('design'));
        }

        return true;
    }

    public function rules(): array
    {
        return [
            'product_type' => $this->design ? ['prohibited'] : ['required', 'string', Rule::exists('designer_product_types', 'product_type')],
            'file' => ['required', 'file', 'max:25600'],
            'submit_for_review' => ['sometimes', 'boolean'],
        ];
    }
}
