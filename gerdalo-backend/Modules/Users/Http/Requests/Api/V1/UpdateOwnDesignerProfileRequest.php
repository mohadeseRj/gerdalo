<?php

namespace Modules\Users\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Catalog\Services\AdminTranslationService as Translations;

final class UpdateOwnDesignerProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $codes = ['fa', 'en'];
        $rules = Translations::rules('designer', $codes);
        foreach ($codes as $code) {
            $rules["translations.$code"] = ['sometimes', 'array:name,description'];
        }

        return $rules + [
            'links' => 'sometimes|array|list|max:3',
            'links.*' => 'required|url:http,https|max:500',
            'guide_consent' => 'sometimes|boolean',
            'version' => ['required', 'integer', 'min:1'],
            'phone' => ['present', 'nullable', 'string', 'regex:/^\+?[0-9]{8,15}$/', Rule::unique('users')->ignore($this->user())],
        ];
    }
}
