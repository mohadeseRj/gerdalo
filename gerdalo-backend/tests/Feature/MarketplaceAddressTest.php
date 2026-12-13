<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Modules\Users\Models\User;
use Tests\TestCase;

final class MarketplaceAddressTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/fa/v1/account/addresses';

    public function test_marketplace_user_saves_private_addresses_and_only_supplies_missing_identity(): void
    {
        $fixture = ['first_name' => 'Original', 'last_name' => 'Fixture', 'password' => Hash::make('Address-fixture-123'), 'is_active' => true];
        $owner = User::create(['type' => User::TYPE_CUSTOMER] + $fixture);
        $other = User::create(['type' => User::TYPE_CUSTOMER] + $fixture);
        $admin = User::create(['type' => User::TYPE_ADMIN] + $fixture);

        $this->getJson(self::URL)->assertUnauthorized();
        $this->actingAs($admin, 'api')->getJson(self::URL)->assertForbidden();
        $this->actingAs($owner, 'api')->getJson(self::URL)->assertOk()
            ->assertJsonPath('data.required_identity', ['national_id'])->assertJsonCount(0, 'data.addresses');

        $locations = $this->getJson('/api/fa/v1/account/address-locations')->assertOk()->assertJsonCount(31, 'data')->json('data');
        $province = $locations[0];
        $city = $province['cities'][0];
        $fields = [
            'province_id' => $province['id'], 'city_id' => $city['id'],
            'latitude' => $city['latitude'], 'longitude' => $city['longitude'],
            'address_line' => 'Private fixture address', 'plate' => '12', 'unit' => null,
            'postal_code' => '۰۱۲۳۴۵۶۷۸۹', 'recipient_is_other' => true,
        ];
        $this->postJson(self::URL, array_replace($fields, ['city_id' => $locations[1]['cities'][0]['id']]))
            ->assertUnprocessable()->assertJsonValidationErrors(['city_id', 'recipient_name', 'recipient_phone']);
        $this->postJson(self::URL, array_replace($fields, ['recipient_is_other' => false]))
            ->assertUnprocessable()->assertJsonValidationErrors('national_id');
        $this->assertDatabaseCount('marketplace_addresses', 0);

        $this->postJson(self::URL, $fields + [
            'national_id' => '۰۱۲۳۴۵۶۷۸۹', 'recipient_name' => 'Other Recipient', 'recipient_phone' => '۰۹۰۰۰۰۰۰۰۴۲',
            'first_name' => 'Should not change', 'user_id' => $other->id,
        ])->assertCreated()
            ->assertJsonPath('data.required_identity', [])
            ->assertJsonPath('data.address.postal_code', '0123456789')
            ->assertJsonPath('data.address.recipient_phone', '09000000042');
        $this->assertSame('Original', $owner->fresh()->first_name);
        $this->assertSame('0123456789', $owner->fresh()->national_id);
        $this->assertStringNotContainsString('Private fixture address', DB::table('marketplace_addresses')->sole()->details);

        $this->actingAs($owner->fresh(), 'api')->postJson(self::URL, array_replace($fields, [
            'recipient_is_other' => false, 'recipient_name' => 'Discard', 'recipient_phone' => 'discard',
        ]))->assertCreated()->assertJsonMissingPath('data.address.recipient_name')
            ->assertJsonMissingPath('data.address.recipient_phone');
        $this->getJson(self::URL)->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonCount(2, 'data.addresses');
        $this->actingAs($other, 'api')->getJson(self::URL)->assertOk()->assertJsonCount(0, 'data.addresses');
    }
}
