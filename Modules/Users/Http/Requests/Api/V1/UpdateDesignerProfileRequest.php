<?php

namespace Modules\Users\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Modules\Catalog\Services\AdminTranslationService as Translations;

final class UpdateDesignerProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $codes = Translations::languages()->pluck('code')->all();

        return Translations::rules('designer', $codes) + [
            'version' => ['required', 'integer', 'min:1'],
        ];
    }
}
