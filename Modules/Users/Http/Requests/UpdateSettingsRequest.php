<?php

namespace Modules\Users\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateSettingsRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return auth()->check();
    }

    /**
     * Get the validation rules that apply to the request.
     * All fields optional: only provided visibility toggles are updated.
     */
    public function rules(): array
    {
        return [
            'email_visible' => 'nullable|boolean',
            'phone_visible' => 'nullable|boolean',
            // 'counterparty_visible' => 'nullable|boolean',
            // 'region_country_visible' => 'nullable|boolean',
        ];
    }
}
