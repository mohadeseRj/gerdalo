<?php

namespace Modules\Users\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

final class AcceptDesignerTermsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return ['version' => ['required', 'integer', 'min:1'], 'accepted' => ['required', 'accepted']];
    }
}
