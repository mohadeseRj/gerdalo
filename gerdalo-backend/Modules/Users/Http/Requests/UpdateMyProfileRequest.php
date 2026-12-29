<?php

namespace Modules\Users\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateMyProfileRequest extends FormRequest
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
     */
    public function rules(): array
    {
        return [
            'first_name' => 'sometimes|required|string|max:100',
            'last_name' => 'sometimes|required|string|max:100',
            'region_id' => 'nullable|integer|exists:regions,id',
            'country_id' => 'nullable|integer|exists:countries,id',
            'position' => 'nullable|string|max:100',
            'phone' => 'nullable|string|max:50',
            'about' => 'nullable|string|max:5000',
            'role_ids' => 'nullable|array',
            'role_ids.*' => 'integer|exists:roles,id',
            'sector_ids' => 'nullable|array',
            'sector_ids.*' => 'integer|exists:sectors,id',
            'sub_sector_ids' => 'nullable|array',
            'sub_sector_ids.*' => 'integer|exists:sub_sectors,id',
        ];
    }

    /**
     * Get custom messages for validator errors.
     */
    public function messages(): array
    {
        return [
            'first_name.required' => 'نام را وارد کنید.',
            'last_name.required' => 'نام خانوادگی را وارد کنید.',
            'region_id.exists' => 'Selected region does not exist',
            'country_id.exists' => 'Selected country does not exist',
        ];
    }
}
