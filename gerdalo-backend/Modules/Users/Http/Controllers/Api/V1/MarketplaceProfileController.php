<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

final class MarketplaceProfileController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();

        return $this->panelData([
            'first_name' => $user->first_name,
            'last_name' => $user->last_name,
            'national_id' => $user->national_id,
            'birth_date' => $user->birth_date?->format('Y-m-d'),
            'gender' => $user->gender,
            'contact_email' => $user->contact_email ?? $user->email,
        ])->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request): JsonResponse
    {
        if (is_string($request->input('national_id'))) {
            $request->merge(['national_id' => strtr($request->input('national_id'), [
                '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
                '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
                '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4',
                '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
            ])]);
        }

        $fields = $request->validate([
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
            'national_id' => ['nullable', 'string', 'regex:/\A[0-9]{10}\z/'],
            'birth_date' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today'],
            'gender' => ['nullable', 'string', Rule::in(['female', 'male', 'other'])],
            'contact_email' => ['nullable', 'string', 'email', 'max:190'],
        ]);
        $request->user()->forceFill($fields)->save();

        return $this->show($request);
    }
}
