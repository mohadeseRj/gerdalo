<?php

namespace Tests\Feature;

use App\Services\MarketplaceSettings;
use App\Support\InputText;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Modules\Log\Models\LogEntry;
use Modules\Users\Models\User;
use Tests\TestCase;

final class MarketplaceSettingsTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/fa/v1/webmaster/settings';

    public function test_normalization(): void
    {
        foreach (['۰۹۱۲ ۳۴۵', '٠٩١٢٣٤٥', '0912345'] as $value) {
            $this->assertSame('0912345', InputText::number($value));
        }
        $this->assertSame('یک کتاب', InputText::normalize('  يك   كتاب  '));
    }

    public function test_slug_can_return_to_an_earlier_address_without_a_cycle(): void
    {
        foreach ([['a', 'b'], ['b', 'c'], ['c', 'a']] as [$from, $to]) {
            \App\Services\LocalizedRedirect::move("/products/$from", "/products/$to");
        }
        $this->assertDatabaseHas('seo_redirects', ['old_url' => '/products/a', 'is_active' => false]);
        $this->assertDatabaseHas('seo_redirects', ['old_url' => '/products/c', 'new_url' => '/products/a', 'is_active' => true]);
    }

    public function test_settings_history_and_calendar(): void
    {
        $admin = User::create([
            'email' => 'settings@example.test', 'first_name' => 'Test', 'last_name' => 'Admin',
            'password' => bcrypt('test'), 'type' => 'admin', 'user_type' => 'Admin', 'is_active' => true,
        ]);
        $this->actingAs($admin, 'api');
        $this->getJson(self::URL)->assertForbidden();
        \Modules\Auth\Models\Permission::firstOrCreate(['name' => 'logs.view', 'guard_name' => 'api'], [
            'display_name' => 'Logs', 'group' => 'Logs', 'description' => 'Logs',
        ]);
        $admin->givePermissionTo(['settings.view', 'settings.update', 'logs.view']);
        $data = $this->getJson(self::URL)->assertOk()->assertJsonPath('data.values.minimum_payout', null)->json('data');
        $this->assertSame([5], $data['values']['weekly_days_off']);
        $this->assertSame(2, $data['values']['design_review_days']);
        foreach ([0, -1, 1.5, 366] as $days) {
            $invalid = $data;
            $invalid['values']['design_review_days'] = $days;
            $this->putJson(self::URL, $invalid)->assertUnprocessable()->assertJsonValidationErrors('design_review_days');
        }
        $thursday = CarbonImmutable::parse('2026-03-19 12:00:00', 'UTC');
        $this->assertSame('2026-03-21 12:00:00', MarketplaceSettings::addWorkingDays($thursday, 1)->toDateTimeString());
        foreach ([[1, 2, 3, 4, 5, 6, 7], [5, 5], [0]] as $days) {
            $invalid = $data;
            $invalid['values']['weekly_days_off'] = $days;
            $this->putJson(self::URL, $invalid)->assertUnprocessable();
        }
        $invalid = $data;
        $invalid['values']['production_min'] = '2.0000000000000000001';
        $this->putJson(self::URL, $invalid)->assertUnprocessable()->assertJsonValidationErrors('production_max');
        $invalid = $data;
        $invalid['values']['designer_fee'] = '1.5';
        $this->putJson(self::URL, $invalid)->assertUnprocessable()->assertJsonValidationErrors('designer_fee');
        $data['values']['reservation_minutes'] = '۴۵';
        $data['values']['holidays'] = ['2026-03-21'];
        $this->putJson(self::URL, $data)->assertOk()->assertJsonPath('data.values.reservation_minutes', 45);
        $this->putJson(self::URL, $data)->assertStatus(409);
        $this->getJson(self::URL.'/history')->assertOk()->assertJsonPath('data.0.actor', 'Test Admin')
            ->assertJsonPath('data.0.changes.0.from', 30)->assertJsonPath('data.0.changes.0.to', 45);
        $date = CarbonImmutable::parse('2026-03-20 12:00:00', 'UTC');
        $this->assertSame('2026-03-22 12:00:00', MarketplaceSettings::addWorkingDays($date, 1)->toDateTimeString());
        $data['version']++;
        $data['values']['weekly_days_off'] = ['۶', 5];
        $data['values']['design_review_days'] = '۳';
        $this->putJson(self::URL, $data)->assertOk()->assertJsonPath('data.values.design_review_days', 3)
            ->assertJsonPath('data.values.weekly_days_off', [5, 6]);
        $this->assertSame('2026-03-22 12:00:00', MarketplaceSettings::addWorkingDays($thursday, 1)->toDateTimeString());
        $this->getJson('/api/fa/v1/webmaster/logs?action=settings.updated')->assertOk();
        $this->expectException(\LogicException::class);
        LogEntry::where('action', 'settings.updated')->firstOrFail()->delete();
    }
}
