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

    public function test_text_address_edit_and_default_replacement_are_owner_scoped(): void
    {
        $fixture = ['first_name' => 'First', 'last_name' => 'Last', 'password' => Hash::make('fixture'),
            'is_active' => true, 'type' => User::TYPE_CUSTOMER];
        $owner = User::create($fixture + ['phone' => '09123456789']);
        $other = User::create($fixture + ['phone' => '09123456788']);
        $this->actingAs($owner, 'api');
        $province = $this->getJson('/api/fa/v1/account/address-locations')->json('data.0');
        $fields = ['province_id' => $province['id'], 'city_id' => $province['cities'][0]['id'],
            'address_line' => 'Text only address', 'no_plate' => true, 'postal_code' => '0123456789',
            'recipient_is_other' => false];
        $otherCity = $province['cities'][1];
        $this->postJson(self::URL, $fields + ['latitude' => $otherCity['latitude'], 'longitude' => $otherCity['longitude']])
            ->assertUnprocessable()->assertJsonValidationErrors('latitude');
        $first = $this->postJson(self::URL, $fields)->assertCreated()->assertJsonPath('data.address.is_default', true)
            ->assertJsonPath('data.address.latitude', null)->json('data.address.id');
        $second = $this->postJson(self::URL, $fields)->assertCreated()->json('data.address.id');
        $this->postJson(self::URL, $fields)->assertCreated();
        $this->putJson(self::URL.'/'.$second, ['address_line' => 'Edited text address'] + $fields)
            ->assertOk()->assertJsonPath('data.address.address_line', 'Edited text address');
        $this->putJson(self::URL.'/'.$second.'/default')->assertOk();
        $this->putJson(self::URL.'/'.$first.'/default')->assertOk();
        DB::table('marketplace_addresses')->where('id', $second)->update(['last_used_at' => now()]);
        $this->actingAs($other, 'api')->deleteJson(self::URL.'/'.$first)->assertNotFound();
        $this->putJson(self::URL.'/'.$first, $fields)->assertNotFound();
        $this->putJson(self::URL.'/'.$first.'/default')->assertNotFound();
        $this->actingAs($owner, 'api')->deleteJson(self::URL.'/'.$first)->assertOk()
            ->assertJsonPath('data.addresses.1.id', $second)->assertJsonPath('data.addresses.1.is_default', true);
        $this->assertSoftDeleted('marketplace_addresses', ['id' => $first]);
    }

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
