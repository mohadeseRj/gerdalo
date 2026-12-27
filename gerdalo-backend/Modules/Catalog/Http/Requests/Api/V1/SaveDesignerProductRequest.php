<?php

namespace Modules\Catalog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Services\AdminTranslationService as Translations;
use Modules\Catalog\Services\CatalogProductAttributes;

final class SaveDesignerProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $id = $this->route('product');
        $rules = Translations::rules('product', ['fa', 'en']);
        foreach (['fa', 'en'] as $locale) {
            $rules["translations.$locale"] = ['sometimes', 'array:name,description'];
        }

        return $rules + [
            'version' => [$id ? 'required' : 'prohibited', 'integer', 'min:1'],
            'product_type' => [$id ? 'prohibited' : 'required', 'string', Rule::exists('designer_product_types', 'product_type')],
            'design_version_id' => ['present', 'nullable', 'integer', 'min:1'],
            'share_toman' => ['present', 'nullable', 'integer', 'min:0', 'max:'.DesignerProductType::MAX_PRICE],
            'design_factor' => ['sometimes', 'integer', 'between:0,1000'],
            'model_ids' => ['present', 'array'],
            'model_ids.*' => ['integer', 'min:1', 'distinct'],
        ] + self::taxonomyRules() + CatalogProductAttributes::RULES;
    }

    public static function taxonomyRules(): array
    {
        return [
            'collection_ids' => ['sometimes', 'array', 'list', 'max:'.config('catalog.taxonomies.designer_collections')],
            'collection_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
            'tag_ids' => ['sometimes', 'array', 'list', 'max:'.config('catalog.taxonomies.designer_tags')],
            'tag_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
        ];
    }
}
