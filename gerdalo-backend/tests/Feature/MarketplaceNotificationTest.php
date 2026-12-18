<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Users\Models\User;
use Tests\TestCase;

class MarketplaceNotificationTest extends TestCase
{
    use RefreshDatabase;

    private const ADMIN = '/api/v1/admin/notifications';
    private const INBOX = '/api/fa/v1/account/notifications';

    public function test_admin_permission_and_recipient_search(): void
    {
        $admin = $this->user('admin');
        $buyer = $this->user(firstName: 'Sample');
        $this->user(active: false, firstName: 'Sample');
        $this->getJson(self::ADMIN.'/recipients')->assertUnauthorized();
        $this->actingAs($buyer, 'api')->postJson(self::ADMIN, [])->assertForbidden();
        $this->actingAs($admin, 'api')->getJson(self::ADMIN.'/recipients')->assertForbidden();
        $this->postJson(self::ADMIN, [])->assertForbidden();

        $admin->givePermissionTo(PermissionCatalog::SEND_NOTIFICATIONS);
        $this->getJson(self::ADMIN.'/recipients?q=Sample%20Fixture')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $buyer->id);
    }

    public function test_selected_delivery_and_reads_are_private_and_retries_do_not_duplicate(): void
    {
        $admin = $this->user('admin');
        $admin->givePermissionTo(PermissionCatalog::SEND_NOTIFICATIONS);
        $buyer = $this->user();
        $other = $this->user();
        $inactive = $this->user(active: false);
        $payload = ['request_id' => (string) Str::uuid(), 'message' => 'A selected message.', 'audience' => 'selected'];

        $this->actingAs($admin, 'api')->postJson(self::ADMIN, $payload + ['recipient_ids' => [$buyer->id, $inactive->id]])
            ->assertUnprocessable()->assertJsonValidationErrors('recipient_ids');
        $this->assertDatabaseCount('notifications', 0);

        $payload['recipient_ids'] = [$buyer->id];
        $this->postJson(self::ADMIN, $payload)->assertCreated()->assertJsonPath('data.sent_count', 1);
        $this->postJson(self::ADMIN, $payload)->assertOk()->assertJsonPath('data.sent_count', 1);
        $this->postJson(self::ADMIN, array_replace($payload, ['message' => 'Different text.']))->assertConflict();
        $this->assertDatabaseCount('notifications', 1);

        $this->actingAs($buyer, 'api')->getJson(self::INBOX.'/unread')->assertOk()->assertJsonPath('data.count', 1);
        $noticeId = $this->getJson(self::INBOX)->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.message', $payload['message'])->assertJsonPath('data.0.read_at', null)->json('data.0.id');
        $read = self::INBOX.'/'.$noticeId.'/read';
        $this->actingAs($other, 'api')->getJson(self::INBOX)->assertOk()->assertJsonCount(0, 'data');
        $this->putJson($read)->assertNotFound();
        $readAt = $this->actingAs($buyer, 'api')->putJson($read)->assertOk()->json('data.read_at');
        $this->assertNotNull($readAt);
        $this->putJson($read)->assertOk()->assertJsonPath('data.read_at', $readAt);
        $this->getJson(self::INBOX.'/unread')->assertOk()->assertJsonPath('data.count', 0);
    }

    public function test_all_delivery_includes_active_marketplace_accounts(): void
    {
        $admin = $this->user('admin');
        $admin->givePermissionTo(PermissionCatalog::SEND_NOTIFICATIONS);
        $customer = $this->user();
        $designer = $this->user('designer');
        $inactive = $this->user(active: false);
        $this->actingAs($admin, 'api')->postJson(self::ADMIN, [
            'request_id' => (string) Str::uuid(), 'message' => 'A site announcement.', 'audience' => 'all',
        ])->assertCreated()->assertJsonPath('data.sent_count', 2);

        $this->assertEqualsCanonicalizing([$customer->id, $designer->id], DB::table('notifications')->pluck('notifiable_id')->all());
        $this->assertSame(0, $inactive->notifications()->count());
    }

    public function test_seller_rejection_delivers_the_reason_to_the_applicant(): void
    {
        $admin = $this->user('admin');
        $admin->givePermissionTo('designers.reject');
        $buyer = $this->user();
        $other = $this->user();
        $application = $this->actingAs($buyer, 'api')->postJson('/api/fa/v1/account/seller-application', [
            'experience' => 'Illustration and print design', 'plans' => 'Sell my original patterns',
        ])->assertCreated()->json('data.application.id');
        $reason = 'لطفاً لینک نمونه‌کار را اصلاح کنید.';
        $reject = '/api/v1/admin/designers/'.$buyer->id.'/reject';
        $this->actingAs($admin, 'api')->postJson($reject, ['application_id' => $application, 'reason' => $reason])->assertOk();
        $this->postJson($reject, ['application_id' => $application, 'reason' => $reason])->assertConflict();

        $this->actingAs($buyer, 'api')->getJson(self::INBOX)->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.kind', 'seller_rejected')->assertJsonPath('data.0.message', $reason);
        $this->actingAs($other, 'api')->getJson(self::INBOX.'/unread')->assertOk()->assertJsonPath('data.count', 0);
    }

    private function user(string $type = 'customer', bool $active = true, string $firstName = 'Test'): User
    {
        return tap(User::create([
            'first_name' => $firstName, 'last_name' => 'Fixture', 'type' => $type, 'is_active' => $active,
            'email' => Str::uuid().'@example.test', 'password' => Hash::make('Local-test-password'),
        ]), fn (User $user) => $user->forceFill(['national_id' => '0012345678'])->save());
    }
}
