<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Modules\Users\Models\User;
use Tests\TestCase;

final class MarketplaceProfileTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/fa/v1/account/profile';

    public function test_partial_identity_uniqueness_and_lock(): void
    {
        $fixture = ['first_name' => 'First', 'last_name' => 'Last', 'password' => Hash::make('fixture'),
            'is_active' => true, 'type' => User::TYPE_CUSTOMER];
        $owner = User::create($fixture);
        $other = User::create($fixture);
        $this->actingAs($owner, 'api')->putJson(self::URL, ['display_name' => 'Sample', 'national_id' => '0123456789'])
            ->assertOk()->assertJsonPath('data.display_name', 'Sample');
        $this->actingAs($other, 'api')->putJson(self::URL, ['national_id' => '0123456789'])->assertUnprocessable();
        $this->putJson(self::URL, ['national_id' => '1111111111'])->assertUnprocessable();
        $owner->forceFill(['designer_application' => ['id' => 'fixture']])->save();
        $this->actingAs($owner, 'api')->putJson(self::URL, ['first_name' => 'Changed'])->assertUnprocessable();
        $this->putJson(self::URL, ['national_id' => null])->assertUnprocessable();
        $this->putJson(self::URL, ['display_name' => 'New'])->assertOk()->assertJsonPath('data.identity_locked', true);
    }

    public function test_empty_name_is_rejected_with_a_persian_message(): void
    {
        $user = User::create(['first_name' => '', 'last_name' => '', 'password' => Hash::make('fixture'),
            'is_active' => true, 'type' => User::TYPE_CUSTOMER]);
        $this->actingAs($user, 'api');
        foreach ([self::URL, '/api/fa/v1/users/profile'] as $url) {
            foreach (['', '   ', null] as $empty) {
                $this->putJson($url, ['first_name' => $empty, 'last_name' => $empty])->assertUnprocessable()
                    ->assertJsonPath('errors.first_name.0', 'نام را وارد کنید.')
                    ->assertJsonPath('errors.last_name.0', 'نام خانوادگی را وارد کنید.');
            }
        }
        // A partial save without the name fields still works.
        $this->putJson(self::URL, ['display_name' => 'Sample'])->assertOk();
        $this->putJson(self::URL, ['first_name' => 'First', 'last_name' => 'Last'])->assertOk()
            ->assertJsonPath('data.first_name', 'First');
    }

    public function test_logout_all_revokes_both_tokens(): void
    {
        $user = User::create(['first_name' => 'First', 'last_name' => 'Last', 'password' => Hash::make('fixture'),
            'is_active' => true, 'type' => User::TYPE_CUSTOMER]);
        $first = auth('api')->login($user);
        $second = auth('api')->login($user);
        $this->app['auth']->forgetGuards();
        $this->withToken($first)->postJson('/api/fa/v1/account/logout-all')->assertOk();
        foreach ([$first, $second] as $token) {
            $this->app['auth']->forgetGuards();
            $this->withToken($token)->getJson(self::URL)->assertUnauthorized();
        }
    }

    public function test_personal_information_can_only_be_read_and_saved_by_its_owner(): void
    {
        $fixture = ['last_name' => 'Fixture', 'password' => Hash::make('Profile-fixture-123'), 'is_active' => true];
        $customer = User::create(['type' => User::TYPE_CUSTOMER, 'first_name' => 'Original', 'gender' => 'other'] + $fixture);
        $other = User::create(['type' => User::TYPE_CUSTOMER, 'first_name' => 'Other'] + $fixture);
        $admin = User::create(['type' => User::TYPE_ADMIN, 'first_name' => 'Admin'] + $fixture);
        $profile = [
            'first_name' => 'Updated', 'last_name' => 'Fixture', 'national_id' => '۰۱۲۳۴۵۶۷۸۹',
            'birth_date' => '2000-02-29', 'gender' => 'female', 'contact_email' => 'private@example.test',
        ];

        $this->getJson(self::URL)->assertUnauthorized();
        $this->actingAs($admin, 'api')->getJson(self::URL)->assertForbidden();
        $this->actingAs($customer, 'api')->getJson(self::URL)->assertOk()->assertJsonPath('data.gender', null);
        $this->putJson(self::URL, array_replace($profile, [
            'national_id' => '123', 'birth_date' => '3000-01-01', 'gender' => 'other',
        ]))->assertUnprocessable()->assertJsonValidationErrors(['national_id', 'birth_date', 'gender']);
        $this->putJson(self::URL, $profile + ['user_id' => $other->id, 'type' => 'admin'])->assertOk()
            ->assertJsonPath('data.national_id', '0123456789')
            ->assertJsonPath('data.birth_date', '2000-02-29')
            ->assertJsonPath('data.gender', 'female');
        $this->getJson(self::URL)->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.contact_email', 'private@example.test');

        $customer->refresh();
        $this->assertSame(User::TYPE_CUSTOMER, $customer->type);
        $this->assertNull($customer->email);
        $this->assertNotSame('0123456789', DB::table('users')->where('id', $customer->id)->value('national_id'));
        $this->assertArrayNotHasKey('national_id', $customer->toArray());
        $this->assertSame('Other', $other->fresh()->first_name);
        $this->actingAs($other, 'api')->getJson(self::URL)->assertOk()
            ->assertJsonPath('data.national_id', null)->assertJsonPath('data.contact_email', null);
    }
}
