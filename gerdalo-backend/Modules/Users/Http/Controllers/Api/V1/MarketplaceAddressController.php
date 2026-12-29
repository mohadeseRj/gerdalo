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
use Modules\Users\Support\AddressInput;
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

    public function store(Request $request, AddressInput $input, ?int $address = null): JsonResponse
    {
        \App\Support\InputText::normalizeNumbers($request, 'national_id');
        foreach (['first_name', 'last_name'] as $field) {
            if (is_string($request->input($field))) {
                $request->merge([$field => \App\Support\InputText::normalize($request->input($field))]);
            }
        }
        [$location, $details] = $input->validate($request->all());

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
