<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\Users\Support\MarketplaceIdentity;

final class MarketplaceProfileController extends Controller
{
    private const GENDERS = ['female', 'male'];

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();

        return $this->panelData([
            'first_name' => $user->first_name,
            'last_name' => $user->last_name,
            'national_id' => $user->national_id,
            'birth_date' => $user->birth_date?->format('Y-m-d'),
            'gender' => in_array($user->gender, self::GENDERS, true) ? $user->gender : null,
            'contact_email' => $user->contact_email ?? $user->email,
        ])->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request): JsonResponse
    {
        if ($request->has('national_id')) {
            $request->merge(['national_id' => MarketplaceIdentity::normalizeDigits($request->input('national_id'))]);
        }

        $fields = $request->validate([
            ...MarketplaceIdentity::RULES,
            'national_id' => array_replace(MarketplaceIdentity::RULES['national_id'], ['nullable']),
            'birth_date' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today'],
            'gender' => ['nullable', 'string', Rule::in(self::GENDERS)],
            'contact_email' => ['nullable', 'string', 'email', 'max:190'],
        ]);
        $request->user()->forceFill($fields)->save();

        return $this->show($request);
    }
}
