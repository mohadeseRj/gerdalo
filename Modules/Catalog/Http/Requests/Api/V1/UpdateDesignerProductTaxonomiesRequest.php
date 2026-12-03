<?php

namespace Modules\Catalog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\DesignerProductWorkflow;

final class UpdateDesignerProductTaxonomiesRequest extends FormRequest
{
    public Product $product;

    public function authorize(DesignerProductWorkflow $workflow): bool
    {
        $this->product = $workflow->ownedProducts($this->user())->findOrFail($this->route('product'));

        return true;
    }

    public function rules(): array
    {
        return SaveDesignerProductRequest::taxonomyRules() + ['version' => ['required', 'integer', 'min:1']];
    }
}
