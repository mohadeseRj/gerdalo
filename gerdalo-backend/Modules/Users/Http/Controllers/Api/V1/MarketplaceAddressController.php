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

    public function store(Request $request, IranAddressLocations $locations, ?int $address = null): JsonResponse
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
            'latitude' => ['required_with:longitude', 'nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['required_with:latitude', 'nullable', 'numeric', 'between:-180,180'],
            'address_line' => ['required', 'string', 'min:10', 'max:500'],
            'no_plate' => ['sometimes', 'boolean'],
            'plate' => [Rule::requiredIf(!$request->boolean('no_plate')), 'nullable', 'string', 'max:20'],
            'is_default' => ['sometimes', 'boolean'],
            'unit' => ['nullable', 'string', 'max:20'],
            'postal_code' => ['required', 'string', 'regex:/\A[0-9]{10}\z/'],
            'recipient_is_other' => ['required', 'boolean'],
            'recipient_name' => [Rule::excludeIf(! $request->boolean('recipient_is_other')), 'required', 'string', 'max:200'],
            'recipient_phone' => [Rule::excludeIf(! $request->boolean('recipient_is_other')), 'required', 'string', 'regex:/\A(?:09|\+989)[0-9]{9}\z/'],
        ]);
        $location = Arr::only($fields, ['province_id', 'city_id']);
        if (isset($fields['latitude'])) {
            $scale = cos(deg2rad($fields['latitude']));
            $nearest = collect($provinces)->pluck('cities')->collapse()->sortBy(fn ($city) =>
                ($city['latitude'] - $fields['latitude']) ** 2 + (($city['longitude'] - $fields['longitude']) * $scale) ** 2
            )->first();
            if ($nearest['id'] !== (int) $fields['city_id']) {
                throw \Illuminate\Validation\ValidationException::withMessages(['latitude' => 'outside_city']);
            }
        }
        $details = Arr::except($fields, ['province_id', 'city_id', 'is_default']);
        $details['no_plate'] = $request->boolean('no_plate');
        if ($details['no_plate']) $details['plate'] = null;
        $details['recipient_is_other'] = $request->boolean('recipient_is_other');
        foreach (['latitude', 'longitude'] as $axis) {
            $details[$axis] = isset($details[$axis]) ? (float) $details[$axis] : null;
        }

        $creating = $address === null;
        [$address, $requiredIdentity] = DB::transaction(function () use ($request, $location, $details, $address) {
            $user = User::query()->marketplace()->lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($user->is_active, 403);
            $book = $user->marketplaceAddresses();
            $item = $address ? $book->findOrFail($address) : $book->make();
            $missing = MarketplaceIdentity::missing($user);
            if ($user->phone && !$request->filled('national_id')) {
                $missing = array_diff($missing, ['national_id']);
            }
            if ($details['recipient_is_other'] && $user->phone) $missing = [];
            $identity = Validator::make($request->all(), Arr::only(MarketplaceIdentity::RULES, $missing))->validate();
            if ($identity) MarketplaceIdentity::apply($user, $identity);
            $default = $item->is_default || $request->boolean('is_default') || !$user->marketplaceAddresses()->exists();
            if ($default) $user->marketplaceAddresses()->update(['is_default' => false]);
            $item->fill($location + ['details' => $details, 'is_default' => $default])->save();
            return [$item, MarketplaceIdentity::missing($user)];
        }, 3);

        return $this->panelData([
            'address' => $this->data($address),
            'required_identity' => $requiredIdentity,
        ], $creating ? 201 : 200)->header('Cache-Control', 'private, no-store');
    }

    public function makeDefault(Request $request, int $address): JsonResponse
    {
        DB::transaction(function () use ($request, $address) {
            $user = User::lockForUpdate()->findOrFail($request->user()->id);
            $item = $user->marketplaceAddresses()->findOrFail($address);
            $user->marketplaceAddresses()->update(['is_default' => false]);
            $item->update(['is_default' => true]);
        }, 3);
        return $this->index($request);
    }

    public function destroy(Request $request, int $address): JsonResponse
    {
        DB::transaction(function () use ($request, $address) {
            $user = User::lockForUpdate()->findOrFail($request->user()->id);
            $item = $user->marketplaceAddresses()->findOrFail($address);
            $item->delete();
            if ($item->is_default) {
                $user->marketplaceAddresses()->latest('last_used_at')->latest('id')->first()?->update(['is_default' => true]);
            }
        }, 3);
        return $this->index($request);
    }

    private function data(MarketplaceAddress $address): array
    {
        return $address->only(['id', 'province_id', 'city_id', 'is_default']) + $address->details;
    }
}
