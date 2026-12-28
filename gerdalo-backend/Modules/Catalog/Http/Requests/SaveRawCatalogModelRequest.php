<?php

namespace Modules\Catalog\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Services\AdminTranslationService;
use Modules\Catalog\Services\CatalogProductAttributes;

final class SaveRawCatalogModelRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $rows = $this->input('combinations');
        if (!is_array($rows)) {
            return;
        }
        foreach ($rows as $index => $row) {
            foreach (['price_toman', 'stock'] as $field) {
                if (is_string($row[$field] ?? null)) {
                    $rows[$index][$field] = \App\Support\InputText::number($row[$field]);
                }
            }
        }
        $this->merge(['combinations' => $rows]);
    }

    public function rules(): array
    {
        $locales = implode(',', AdminTranslationService::languages()->pluck('code')->all());

        return [
            'version' => [$this->route('id') ? 'required' : 'prohibited', 'integer', 'min:1'],
            'category_id' => ['required', 'integer', 'exists:catalog_categories,id'],
            'price_revision' => 'sometimes|integer|min:0',
            'prices' => 'sometimes|array',
            'similar_ids' => 'sometimes|array|list|max:30',
            'similar_ids.*' => 'integer|distinct|exists:product_models,id',
            'specifications' => 'sometimes|array|max:100',
            'specifications.*' => 'nullable|string|max:500',
            'extra_photos' => 'sometimes|array|list|max:90',
            'extra_photos.*' => 'array:color_key,side,media_id',
            'extra_photos.*.color_key' => 'required|string|max:24',
            'extra_photos.*.side' => 'required|in:back,detail,sample,sample2',
            'extra_photos.*.media_id' => 'required|integer|min:1',
            'model_3d_id' => 'nullable|integer|min:1',
            'product_type' => ['nullable', 'string', 'max:100', Rule::exists('designer_product_types', 'product_type')],
            'status' => ['required', Rule::in(['draft', 'published', 'inactive'])],
            'translations' => ['present', "array:$locales"],
            'translations.*' => ['array:name,description,print_description,seo_title,seo_description'],
            'translations.*.name' => ['nullable', 'string', 'max:180'],
            'translations.*.description' => ['nullable', 'string', 'max:20000'],
            'translations.*.print_description' => ['nullable', 'string', 'max:20000'],
            'translations.*.seo_title' => ['nullable', 'string', 'max:180'],
            'translations.*.seo_description' => ['nullable', 'string', 'max:320'],
            'color_keys' => ['present', 'array', 'list', 'max:15'],
            'color_keys.*' => ['string', 'distinct:strict'],
            'size_keys' => ['present', 'array', 'list', 'max:7'],
            'size_keys.*' => ['string', 'distinct:strict'],
            'options' => ['present', 'array', 'list', 'max:3'],
            'options.*' => ['required', 'array:name,values'],
            'options.*.name' => ['required', 'string', 'max:80'],
            'options.*.values' => ['required', 'array', 'list', 'min:1', 'max:30'],
            'options.*.values.*' => ['required', 'string', 'max:80'],
            'combinations' => ['present', 'array', 'list', 'max:300'],
            'combinations.*' => ['required', 'array:color_key,size_key,values,price_toman,stock,is_active'],
            'combinations.*.color_key' => ['present', 'nullable', 'string', 'max:24'],
            'combinations.*.size_key' => ['present', 'nullable', 'string', 'max:24'],
            'combinations.*.values' => ['present', 'array', 'list', 'max:3'],
            'combinations.*.values.*' => ['required', 'string', 'max:80'],
            'combinations.*.price_toman' => ['required', 'integer', 'min:0', 'max:'.DesignerProductType::MAX_PRICE],
            'combinations.*.stock' => ['required', 'integer', 'min:0', 'max:2147483647'],
            'combinations.*.is_active' => ['required', 'boolean'],
            'media' => ['present', 'array', 'list', 'max:60'],
            'media.*' => ['required', 'array:color_key,kind,media_id,is_default'],
            'media.*.color_key' => ['present', 'nullable', 'string', 'max:24'],
            'media.*.kind' => ['required', Rule::in(['photo', 'mockup'])],
            'media.*.media_id' => ['required', 'integer', 'min:1'],
            'media.*.is_default' => ['required', 'boolean'],
            'print_areas' => ['present', 'array', 'list', 'max:20'],
            'print_areas.*' => ['required', 'array:name,width_mm,height_mm,safe_margin_mm,pixel_width,pixel_height,guide_media_id,frame,fee_toman,side'],
            'print_areas.*.side' => 'sometimes|in:front,back,detail',
            'print_areas.*.fee_toman' => 'sometimes|integer|min:0|max:9007199254740991',
            'print_areas.*.frame' => 'nullable|array:x,y,width,height',
            'print_areas.*.frame.x' => 'required_with:print_areas.*.frame|numeric|between:0,1',
            'print_areas.*.frame.y' => 'required_with:print_areas.*.frame|numeric|between:0,1',
            'print_areas.*.frame.width' => 'required_with:print_areas.*.frame|numeric|gt:0|max:1',
            'print_areas.*.frame.height' => 'required_with:print_areas.*.frame|numeric|gt:0|max:1',
            'print_areas.*.name' => ['required', 'string', 'max:100'],
            'print_areas.*.width_mm' => ['required', 'integer', 'between:1,10000'],
            'print_areas.*.height_mm' => ['required', 'integer', 'between:1,10000'],
            'print_areas.*.safe_margin_mm' => ['required', 'integer', 'between:0,5000'],
            'print_areas.*.pixel_width' => ['required', 'integer', 'between:1,50000'],
            'print_areas.*.pixel_height' => ['required', 'integer', 'between:1,50000'],
            'print_areas.*.guide_media_id' => ['present', 'nullable', 'integer', 'min:1'],
        ] + CatalogProductAttributes::RULES + ($this->has('prices') ? \Modules\Catalog\Services\PriceTables::rules('prices.') : []);
    }

    public function messages(): array
    {
        return [
            'required' => 'این قسمت را کامل کنید.',
            'integer' => 'عدد صحیح وارد کنید.',
            'min' => 'مقدار واردشده کوچک‌تر از حد مجاز است.',
            'max' => 'مقدار واردشده بیش از حد مجاز است.',
            'between' => 'مقدار خارج از محدودهٔ مجاز است.',
            'exists' => 'این انتخاب در دسترس نیست.',
            'combinations.max' => 'تعداد ترکیب‌ها باید حداکثر ۳۰۰ مورد باشد.',
        ];
    }
}
