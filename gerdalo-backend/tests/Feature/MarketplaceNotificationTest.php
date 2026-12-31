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
    use \Tests\SellerApplicationFixtures;

    private const ADMIN = '/api/v1/admin/notifications';
    private const INBOX = '/api/fa/v1/account/notifications';

    public function test_local_sms_preview_is_distinct_from_real_delivery_and_preserves_variant(): void
    {
        $user = $this->user();
        $this->app->instance('notice.channel.sms', new \Modules\Users\Notifications\LocalNoticeChannel('sms'));
        \Modules\Users\Notifications\NoticePublisher::publish($user, 'restock', [
            'product' => 'shirt', 'color' => 'blue', 'size' => 'XL',
        ]);
        $id = $user->notifications()->sole()->id;
        $this->assertDatabaseHas('notice_deliveries', ['notice_id' => $id, 'status' => 'simulated', 'channel' => 'sms']);
        $this->assertSame('sms', cache("notice-preview:$id")['channel']);
        $this->actingAs($user, 'api')->getJson(self::INBOX.'?filter=restock')->assertOk()
            ->assertJsonPath('data.0.path', '/products/shirt/?color=blue&size=XL');
    }

    public function test_bale_outage_keeps_site_notice_and_retry_is_scoped(): void
    {
        $buyer = $this->user();
        $finance = $this->user('admin');
        $finance->givePermissionTo('panel.payments.view');
        $staff = $this->user('admin');
        $staff->givePermissionTo(['panel.designers.view', 'panel.designers.update']);
        \Modules\Users\Notifications\NoticePublisher::publish($buyer, 'seller_approved');
        $this->actingAs($buyer, 'api')->getJson(self::INBOX)->assertOk()
            ->assertJsonPath('data.0.path', '/studio/become-designer/');
        $id = $buyer->notifications()->sole()->id;
        $this->actingAs($finance, 'api')->getJson(self::ADMIN.'/management')->assertOk()->assertJsonCount(0, 'data.failed');
        $this->postJson(self::ADMIN.'/retry/'.$id)->assertNotFound();
        $this->actingAs($staff, 'api')->getJson(self::ADMIN.'/management')->assertOk()
            ->assertJsonPath('data.failed.0.channel', 'bale');
        $this->app->instance('notice.channel.bale', new class implements \Modules\Users\Notifications\NoticeChannel {
            public function send(User $recipient, string $message, string $id): bool { return true; }
        });
        $this->postJson(self::ADMIN.'/retry/'.$id)->assertOk()->assertJsonCount(0, 'data.failed');
        $this->assertDatabaseCount('notifications', 1);
        $this->assertDatabaseHas('notice_deliveries', ['notice_id' => $id, 'status' => 'sent', 'attempts' => 2]);
    }

    public function test_retention_read_all_and_daily_sales(): void
    {
        $user = $this->user('designer');
        $other = $this->user();
        $publish = \Modules\Users\Notifications\NoticePublisher::class;
        $publish::publish($user, 'rules');
        $this->travel(91)->days();
        $publish::publish($user, 'daily_sales', ['amount' => 100]);
        $publish::publish($user, 'daily_sales', ['amount' => 200]);
        $publish::publish($other, 'rules');
        $this->actingAs($user, 'api')->getJson(self::INBOX.'?filter=studio')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.message', 'امروز ۲ فروش به مبلغ ۳۰۰ تومان داشتید.');
        $this->getJson('/api/en/v1/account/notifications')->assertJsonPath('data.0.message', 'Today you made 2 sales for 300 toman.');
        $this->putJson(self::INBOX.'/read-all')->assertOk()->assertJsonPath('data.count', 1);
        $this->getJson(self::INBOX.'/unread')->assertJsonPath('data.count', 0);
        $this->actingAs($other, 'api')->getJson(self::INBOX.'/unread')->assertJsonPath('data.count', 1);
    }

    public function test_templates_preserve_variables_and_panel_sections(): void
    {
        $admin = $this->user('admin');
        $admin->givePermissionTo(['panel.settings.view', 'panel.settings.update', 'panel.orders.view']);
        $url = self::ADMIN.'/templates/order_created';
        $this->actingAs($admin, 'api')->putJson($url, ['fa' => 'بدون متغیر', 'en' => 'Missing'])->assertUnprocessable();
        $this->putJson($url, ['fa' => '{name} {order} {amount}', 'en' => '{order} {name} {amount}'])->assertOk();
        \Modules\Users\Notifications\NoticePublisher::admins('admin_paid');
        \Modules\Users\Notifications\NoticePublisher::admins('admin_gateway_error');
        $this->getJson(self::ADMIN.'/management')->assertOk()->assertJsonCount(1, 'data.inbox')
            ->assertJsonCount(1, 'data.failed');
    }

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
        $buyer->forceFill(['national_id' => null, 'phone' => '09123456789'])->save();
        $this->postJson('/api/fa/v1/account/seller-application/submit', $this->sellerSubmission($buyer))->assertCreated();
        $application = $buyer->fresh()->designer_application['id'];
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
