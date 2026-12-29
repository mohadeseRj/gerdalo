<?php

namespace Modules\Users\Support;

use App\Support\InputText;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** What one address needs, the same in the buyer's account and in a manual order (F-244, F-380). */
final class AddressInput
{
    public function __construct(private readonly IranAddressLocations $locations) {}

    /** @return array{0: array{province_id: int, city_id: int}, 1: array<string, mixed>} columns and the encrypted details */
    public function validate(array $input): array
    {
        foreach (['postal_code', 'recipient_phone'] as $field) {
            if (is_string($input[$field] ?? null)) $input[$field] = InputText::number($input[$field]);
        }
        foreach (['address_line', 'recipient_name', 'plate', 'unit'] as $field) {
            if (is_string($input[$field] ?? null)) $input[$field] = InputText::normalize($input[$field]);
        }
        $flag = fn (string $key) => filter_var($input[$key] ?? false, FILTER_VALIDATE_BOOLEAN);
        $provinces = collect($this->locations->all())->keyBy('id');
        $provinceId = $input['province_id'] ?? null;
        $selected = is_numeric($provinceId) ? $provinces->get((int) $provinceId) : null;
        $fields = Validator::make($input, [
            'province_id' => ['required', 'integer', Rule::in($provinces->keys()->all())],
            'city_id' => ['required', 'integer', Rule::in(array_column($selected['cities'] ?? [], 'id'))],
            'latitude' => ['required_with:longitude', 'nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['required_with:latitude', 'nullable', 'numeric', 'between:-180,180'],
            'address_line' => ['required', 'string', 'min:10', 'max:500'],
            'no_plate' => ['sometimes', 'boolean'],
            'plate' => [Rule::requiredIf(!$flag('no_plate')), 'nullable', 'string', 'max:20'],
            'is_default' => ['sometimes', 'boolean'],
            'unit' => ['nullable', 'string', 'max:20'],
            'postal_code' => ['required', 'string', 'regex:/\A[0-9]{10}\z/'],
            'recipient_is_other' => ['required', 'boolean'],
            'recipient_name' => [Rule::excludeIf(!$flag('recipient_is_other')), 'required', 'string', 'max:200'],
            'recipient_phone' => [Rule::excludeIf(!$flag('recipient_is_other')), 'required', 'string', 'regex:/\A(?:09|\+989)[0-9]{9}\z/'],
        ])->validate();
        $location = Arr::only($fields, ['province_id', 'city_id']);
        if (isset($fields['latitude'])) {
            $scale = cos(deg2rad($fields['latitude']));
            $nearest = collect($provinces)->pluck('cities')->collapse()->sortBy(fn ($city) =>
                ($city['latitude'] - $fields['latitude']) ** 2 + (($city['longitude'] - $fields['longitude']) * $scale) ** 2
            )->first();
            if ($nearest['id'] !== (int) $fields['city_id']) {
                throw ValidationException::withMessages(['latitude' => 'outside_city']);
            }
        }
        $details = Arr::except($fields, ['province_id', 'city_id', 'is_default']);
        $details['no_plate'] = $flag('no_plate');
        if ($details['no_plate']) $details['plate'] = null;
        $details['recipient_is_other'] = $flag('recipient_is_other');
        foreach (['latitude', 'longitude'] as $axis) {
            $details[$axis] = isset($details[$axis]) ? (float) $details[$axis] : null;
        }

        return [$location, $details];
    }
}
