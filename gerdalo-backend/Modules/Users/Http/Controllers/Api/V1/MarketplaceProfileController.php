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
            'display_name' => $user->display_name,
            'identity_locked' => (bool) $user->designer_application,
            'last_name' => $user->last_name,
            'national_id' => $user->national_id,
            'birth_date' => $user->birth_date?->format('Y-m-d'),
            'gender' => in_array($user->gender, self::GENDERS, true) ? $user->gender : null,
            'contact_email' => $user->contact_email ?? $user->email,
        ])->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request): JsonResponse
    {
        \App\Support\InputText::normalizeNumbers($request, 'national_id');
        foreach (['first_name', 'last_name'] as $key) {
            if (is_string($request->input($key))) {
                $request->merge([$key => \App\Support\InputText::normalize($request->input($key))]);
            }
        }
        $fa = app()->getLocale() === 'fa';
        $fields = $request->validate([
            ...MarketplaceIdentity::RULES,
            // The name columns are NOT NULL: a name may be left out of a partial save, but not sent empty.
            'first_name' => ['sometimes', 'required', 'string', 'max:100'],
            'last_name' => ['sometimes', 'required', 'string', 'max:100'],
            'display_name' => ['nullable', 'string', 'max:100'],
            'national_id' => array_replace(MarketplaceIdentity::RULES['national_id'], ['nullable']),
            'birth_date' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today'],
            'gender' => ['nullable', 'string', Rule::in(self::GENDERS)],
            'contact_email' => ['nullable', 'string', 'email', 'max:190'],
        ], [
            'first_name.required' => $fa ? 'نام را وارد کنید.' : 'Enter your first name.',
            'last_name.required' => $fa ? 'نام خانوادگی را وارد کنید.' : 'Enter your last name.',
        ]);
        \Illuminate\Support\Facades\DB::transaction(function () use ($request, $fields) {
            $user = \Modules\Users\Models\User::lockForUpdate()->findOrFail($request->user()->id);
            MarketplaceIdentity::apply($user, $fields);
            $request->user()->refresh();
        });

        return $this->show($request);
    }

    public function logoutAll(Request $request): JsonResponse
    {
        $request->user()->increment('session_version');
        return $this->panelData([]);
    }
}
