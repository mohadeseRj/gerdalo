<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Modules\Users\Models\MarketplaceAddress;
use Modules\Users\Models\User;
use Modules\Users\Support\IranAddressLocations;
use Modules\Users\Support\MarketplaceIdentity;

final class MarketplaceAddressController extends Controller
{
    public function locations(IranAddressLocations $locations): JsonResponse
    {
        return $this->panelData($locations->all())->header('Cache-Control', 'private, max-age=3600');
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        return $this->panelData([
            'addresses' => $user->marketplaceAddresses()->latest('id')->get()->map($this->data(...)),
            'required_identity' => MarketplaceIdentity::missing($user),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request, IranAddressLocations $locations): JsonResponse
    {
        \App\Support\InputText::normalizeNumbers($request, 'national_id', 'postal_code', 'recipient_phone');
        foreach (['address_line', 'recipient_name', 'first_name', 'last_name', 'plate', 'unit'] as $field) {
            if (is_string($request->input($field))) {
                $request->merge([$field => \App\Support\InputText::normalize($request->input($field))]);
            }
        }

        $provinces = collect($locations->all())->keyBy('id');
        $provinceId = $request->input('province_id');
        $selectedProvince = is_numeric($provinceId) ? $provinces->get((int) $provinceId) : null;
        $fields = $request->validate([
            'province_id' => ['required', 'integer', Rule::in($provinces->keys()->all())],
            'city_id' => ['required', 'integer', Rule::in(array_column($selectedProvince['cities'] ?? [], 'id'))],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'address_line' => ['required', 'string', 'max:500'],
            'plate' => ['required', 'string', 'max:20'],
            'unit' => ['nullable', 'string', 'max:20'],
            'postal_code' => ['required', 'string', 'regex:/\A[0-9]{10}\z/'],
            'recipient_is_other' => ['required', 'boolean'],
            'recipient_name' => [Rule::excludeIf(! $request->boolean('recipient_is_other')), 'required', 'string', 'max:200'],
            'recipient_phone' => [Rule::excludeIf(! $request->boolean('recipient_is_other')), 'required', 'string', 'regex:/\A(?:09|\+989)[0-9]{9}\z/'],
        ]);
        $location = Arr::only($fields, ['province_id', 'city_id']);
        $details = Arr::except($fields, array_keys($location));
        $details['recipient_is_other'] = $request->boolean('recipient_is_other');
        $details['latitude'] = (float) $details['latitude'];
        $details['longitude'] = (float) $details['longitude'];

        [$address, $requiredIdentity] = DB::transaction(function () use ($request, $location, $details) {
            $user = User::query()->marketplace()->lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($user->is_active, 403);
            $identity = Validator::make(
                $request->all(),
                Arr::only(MarketplaceIdentity::RULES, MarketplaceIdentity::missing($user)),
            )->validate();
            if ($identity !== []) {
                $user->forceFill($identity)->save();
            }

            return [$user->marketplaceAddresses()->create($location + ['details' => $details]), MarketplaceIdentity::missing($user)];
        }, 3);

        return $this->panelData([
            'address' => $this->data($address),
            'required_identity' => $requiredIdentity,
        ], 201)->header('Cache-Control', 'private, no-store');
    }

    private function data(MarketplaceAddress $address): array
    {
        return $address->only(['id', 'province_id', 'city_id']) + $address->details;
    }
}
