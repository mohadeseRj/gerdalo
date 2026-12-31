<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Users\Models\User;
use Modules\Users\Services\SellerRequests;
use Tests\TestCase;

final class SellerRequestTest extends TestCase
{
    use RefreshDatabase;
    use \Tests\SellerApplicationFixtures;

    private const API = '/api/fa/v1/account/seller-application';

    private function user(string $type = 'customer'): User
    {
        return User::create(['type' => $type, 'is_active' => true, 'phone' => '09'.random_int(100000000, 999999999),
            'first_name' => 'نام', 'last_name' => 'خانوادگی', 'email' => null, 'password' => bcrypt('local')]);
    }

    public function test_legacy_post_is_closed_even_for_a_complete_account(): void
    {
        $buyer = $this->user();
        $buyer->forceFill(['national_id' => '1234567891'])->save();
        $this->actingAs($buyer, 'api')->postJson(self::API, [
            'experience' => 'Illustration', 'plans' => 'Prints', 'portfolio' => 'https://example.test/work',
        ])->assertStatus(405);
        $this->assertNull($buyer->fresh()->designer_status);
        $this->assertNull($buyer->fresh()->designer_application);
        $this->assertDatabaseCount('seller_requests', 0);
        $this->postJson(self::API.'/submit', ['fields' => ['experience' => 'Illustration'], 'step' => 1, 'revision' => 0])
            ->assertUnprocessable()->assertJsonValidationErrors(['identity_file', 'birth_date']);
    }

    public function test_legacy_answers_survive_draft_and_resubmission(): void
    {
        $buyer = $this->user();
        $legacy = ['experience' => 'Illustration', 'plans' => 'Prints', 'portfolio' => 'https://example.test/work'];
        $buyer->forceFill(['designer_status' => 'rejected', 'designer_application' => $legacy])->save();
        $visible = ['experience' => $legacy['experience'], 'plans' => $legacy['plans']];
        $this->actingAs($buyer, 'api')->getJson(self::API.'/form')->assertOk()->assertJsonPath('step', 1)
            ->assertJsonPath('legacy', $visible)->assertJsonMissingPath('fields.samples');
        $body = $this->sellerSubmission($buyer);
        $this->putJson(self::API.'/draft', ['fields' => [
            'links' => [$legacy['portfolio']], 'shop' => $legacy['portfolio'], 'samples' => [$legacy['portfolio']],
        ]] + $body)->assertUnprocessable()->assertJsonValidationErrors(['links', 'shop', 'samples']);
        $this->putJson(self::API.'/draft', $body + ['advance' => true])->assertOk()->assertJsonPath('step', 2);
        $this->getJson(self::API.'/form')->assertJsonPath('legacy', $visible)->assertJsonPath('step', 2);
        $body['revision'] = 1;
        $body['step'] = 2;
        $this->postJson(self::API.'/submit', $body)->assertCreated()->assertJsonPath('legacy', $visible)
            ->assertJsonMissingPath('fields.samples');
        $this->assertSame($legacy['portfolio'], $buyer->fresh()->designer_application['portfolio']);
    }

    public function test_private_submission_revision_and_approval_debt(): void
    {
        Storage::fake('designer_files');
        $buyer = $this->user();
        $this->actingAs($buyer, 'api');
        $file = $this->file();
        $fields = $this->fields($file);
        $body = ['fields' => $fields, 'revision' => 0, 'step' => 1];
        $this->putJson(self::API.'/draft', $body + ['advance' => true])->assertOk()->assertJsonPath('step', 2);
        $body['revision'] = 1;
        $body['step'] = 2;
        $this->postJson(self::API.'/submit', ['fields' => ['holder' => 'نام دیگر'] + $fields] + $body)
            ->assertUnprocessable()->assertJsonValidationErrors('holder');
        $this->postJson(self::API.'/submit', $body)->assertCreated()->assertJsonPath('status', 'pending_review');
        $this->postJson(self::API.'/submit', $body)->assertConflict();
        $this->actingAs($this->user(), 'api')->get(self::API.'/files/'.$file)->assertNotFound();
        $admin = $this->user('admin');
        $admin->givePermissionTo(['designers.view', 'designers.approve', 'panel.prices.update']);
        $this->actingAs($admin, 'api');
        $url = '/api/v1/admin/designers/'.$buyer->id;
        $this->get("$url/application/$file")->assertForbidden();
        $this->getJson("$url/application")->assertOk()->assertJsonMissingPath('iban')->assertJsonMissingPath('national_id');
        $admin->givePermissionTo(['panel.iban.view', 'panel.identity.view']);
        $this->get("$url/application/$file")->assertOk();
        $this->assertDatabaseHas('logs', ['action' => 'seller.document.view', 'actor_id' => $admin->id]);
        $this->putJson('/api/v1/admin/designers/registration-fee', ['amount' => 152000])->assertOk();
        $id = $buyer->fresh()->designer_application['id'];
        $this->postJson("$url/approve", ['application_id' => $id])->assertOk();
        $this->postJson("$url/approve", ['application_id' => $id])->assertConflict();
        $this->putJson('/api/v1/admin/designers/registration-fee', ['amount' => 190000])->assertOk();
        $this->assertDatabaseHas('seller_registration_debts', ['user_id' => $buyer->id, 'amount_toman' => 152000]);
        $this->assertDatabaseCount('seller_registration_debts', 1);
    }

    public function test_expiration_and_draft_without_complete_fields(): void
    {
        Storage::fake('designer_files');
        $buyer = $this->user();
        $this->actingAs($buyer, 'api');
        $file = $this->file();
        $this->putJson(self::API.'/draft', ['fields' => ['identity_file' => $file], 'revision' => 0, 'step' => 1])->assertOk();
        $this->travel(30)->days();
        SellerRequests::expire();
        $this->assertDatabaseCount('seller_requests', 0);
        Storage::disk('designer_files')->assertMissing(SellerRequests::path($buyer->id, $file));
    }

    public function test_repair_reopens_same_form_and_requires_a_new_acceptance(): void
    {
        Storage::fake('designer_files');
        $buyer = $this->user();
        $this->actingAs($buyer, 'api');
        $fields = $this->fields($this->file());
        $body = ['fields' => $fields, 'revision' => 0, 'step' => 1];
        $this->postJson(self::API.'/submit', $body)->assertCreated();
        $admin = $this->user('admin');
        $admin->givePermissionTo(['designers.view', 'designers.reject']);
        $this->actingAs($admin, 'api');
        $url = '/api/v1/admin/designers/'.$buyer->id;
        $this->getJson($url)->assertOk()->assertJsonPath('data.reviewer', 'نام خانوادگی');
        $decision = ['application_id' => $buyer->fresh()->designer_application['id']];
        $this->postJson("$url/repair", $decision)->assertUnprocessable();
        $this->postJson("$url/repair", $decision + ['reason' => 'اصلاح تصویر'])->assertOk();
        $this->actingAs($buyer->fresh(), 'api');
        $this->getJson(self::API.'/form')->assertOk()->assertJsonPath('reason', 'اصلاح تصویر')
            ->assertJsonPath('fields.identity_file', $fields['identity_file']);
        DB::table('designer_terms_versions')->insert(['version' => 2, 'body' => 'نسخه دوم', 'effective_at' => now()]);
        $body['revision'] = 2;
        $this->postJson(self::API.'/submit', $body)->assertUnprocessable()->assertJsonValidationErrors('terms_version');
        $body['fields']['terms_version'] = 2;
        $this->postJson(self::API.'/submit', $body)->assertCreated();
        $this->assertDatabaseCount('seller_registration_debts', 0);
    }

    public function test_five_steps_resume_without_bank_details_or_a_public_profile(): void
    {
        $buyer = $this->user();
        $body = $this->sellerSubmission($buyer);
        $fields = array_diff_key($body['fields'], array_flip(['iban', 'card', 'holder', 'artist']));
        $fields['gender'] = 'female';
        $fields['document'] = 'card';
        $fields['identity_back_file'] = $this->file(true);
        $this->get(self::API.'/files/'.$fields['identity_file'])->assertForbidden();
        $this->postJson(self::API.'/submit', ['fields' => $fields] + $body)
            ->assertUnprocessable()->assertJsonValidationErrors('accept_terms');
        $draft = ['fields' => ['terms_version' => $fields['terms_version'], 'accept_terms' => true],
            'advance' => true, 'step' => 1, 'revision' => 0];
        $this->putJson(self::API.'/draft', $draft)->assertOk()->assertJsonPath('step', 2);
        $this->assertDatabaseHas('designer_terms_acceptances', ['designer_id' => $buyer->id, 'version' => $fields['terms_version']]);
        $this->getJson(self::API.'/form')->assertJsonPath('step', 2)->assertJsonPath('fields.accept_terms', true);
        $fields['identity_file'] = $this->file();
        unset($fields['identity_back_file']);
        $identity = ['fields' => $fields, 'advance' => true, 'step' => 2, 'revision' => 1];
        $this->putJson(self::API.'/draft', $identity)->assertUnprocessable()->assertJsonValidationErrors('identity_back_file');
        $identity['fields']['identity_back_file'] = $fields['identity_file'];
        $this->putJson(self::API.'/draft', $identity)->assertUnprocessable()->assertJsonValidationErrors('identity_back_file');
        $identity['fields']['identity_back_file'] = $this->file();
        $this->putJson(self::API.'/draft', $identity)->assertUnprocessable()->assertJsonValidationErrors('identity_back_file');
        $fields['identity_back_file'] = $this->file(true);
        $this->get(self::API.'/files/'.$fields['identity_back_file'])->assertForbidden();
        foreach ([2, 3, 4, 5] as $step) {
            $draft = ['fields' => $fields, 'advance' => true, 'step' => $step, 'revision' => $step - 1];
            $this->putJson(self::API.'/draft', $draft)->assertOk()->assertJsonPath('step', min(5, $step + 1));
        }
        $draft['revision'] = 5;
        foreach (['accept_rights', 'accept_accuracy'] as $key) {
            $this->postJson(self::API.'/submit', ['fields' => [$key => false] + $fields] + $draft)
                ->assertUnprocessable()->assertJsonValidationErrors($key);
        }
        $this->postJson(self::API.'/submit', $draft)->assertCreated()->assertJsonMissingPath('fields.iban');
        $this->postJson(self::API.'/submit', $draft)->assertConflict();
        $this->assertDatabaseCount('seller_requests', 1);
        $admin = $this->user('admin');
        $admin->givePermissionTo(['designers.view', 'designers.approve', 'panel.identity.view']);
        $this->actingAs($admin, 'api');
        $url = '/api/v1/admin/designers/'.$buyer->id;
        $this->getJson("$url/application")->assertOk()->assertJsonPath('gender', 'female')
            ->assertJsonPath('identity_file', $fields['identity_file'])
            ->assertJsonPath('identity_back_file', $fields['identity_back_file'])->assertJsonMissingPath('iban');
        $this->get("$url/application/".$fields['identity_back_file'])->assertOk();
        $admin->revokePermissionTo('panel.identity.view');
        $this->getJson("$url/application")->assertOk()->assertJsonMissingPath('identity_back_file');
        $this->get("$url/application/".$fields['identity_back_file'])->assertForbidden();
        $admin->givePermissionTo('panel.identity.view');
        $this->postJson("$url/approve", ['application_id' => $buyer->fresh()->designer_application['id']])->assertOk();
        $this->assertDatabaseCount('designer_terms_acceptances', 1);
        $this->assertDatabaseCount('seller_registration_debts', 1);
        app('auth')->forgetGuards();
        foreach (['fa', 'en'] as $locale) {
            foreach (["/api/v1/seller-guide?locale=$locale", "/api/v1/designers?locale=$locale"] as $path) {
                $public = $this->getJson($path)->assertOk();
                $this->assertFalse(str_contains($public->getContent(), $fields['national_id']));
                $this->assertFalse(str_contains($public->getContent(), $fields['identity_file']));
                $this->assertFalse(str_contains($public->getContent(), 'national_id'));
                $this->assertFalse(str_contains($public->getContent(), 'identity_file'));
                $this->assertFalse(str_contains($public->getContent(), $fields['identity_back_file']));
                $this->assertFalse(str_contains($public->getContent(), 'identity_back_file'));
            }
        }
        $this->get(self::API.'/files/'.$fields['identity_file'])->assertUnauthorized();
        $this->assertFalse(str_contains(json_encode(DB::table('logs')->get()), $fields['national_id']));
    }

    public function test_studio_repair_reopens_the_identity_step_and_preserves_other_answers(): void
    {
        $buyer = $this->user();
        $body = $this->sellerSubmission($buyer);
        $fields = array_diff_key($body['fields'], array_flip(['iban', 'card', 'holder']));
        $draft = ['flow' => 'studio', 'fields' => $fields, 'advance' => true, 'step' => 1, 'revision' => 0];
        foreach (range(1, 5) as $step) {
            $draft['step'] = $step;
            $this->putJson(self::API.'/draft', $draft)->assertOk();
            $draft['revision']++;
        }
        $this->postJson(self::API.'/submit', $draft)->assertCreated();
        $admin = $this->user('admin');
        $admin->givePermissionTo(['designers.view', 'designers.reject']);
        $this->actingAs($admin, 'api');
        $this->postJson('/api/v1/admin/designers/'.$buyer->id.'/repair', [
            'reason' => 'اصلاح مدرک', 'application_id' => $buyer->fresh()->designer_application['id'],
        ])->assertOk();
        $this->actingAs($buyer->fresh(), 'api');
        $state = $this->getJson(self::API.'/form')->assertOk()->assertJsonPath('reason', 'اصلاح مدرک')
            ->assertJsonPath('fields.specialties', $fields['specialties'])->json();
        $replacement = $this->file();
        $fields = $state['fields'];
        $fields['identity_file'] = $replacement;
        $draft = ['flow' => 'studio', 'fields' => $fields, 'advance' => true, 'step' => 2, 'revision' => $state['revision']];
        foreach ([2, 3, 4, 5] as $step) {
            $draft['step'] = $step;
            $this->putJson(self::API.'/draft', $draft)->assertOk();
            $draft['revision']++;
        }
        $this->postJson(self::API.'/submit', $draft)->assertCreated()->assertJsonPath('fields.identity_file', $replacement);
        $this->assertDatabaseCount('seller_requests', 1);
        $this->assertDatabaseCount('designer_terms_acceptances', 1);
    }

    public function test_identity_upload_discards_exif_and_refuses_invalid_or_oversized_files(): void
    {
        Storage::fake('designer_files');
        $buyer = $this->user();
        $this->actingAs($buyer, 'api');
        $image = imagecreatetruecolor(40, 40);
        ob_start();
        imagejpeg($image);
        $jpeg = ob_get_clean();
        $metadata = "Exif\0\0private-marker";
        $input = substr($jpeg, 0, 2)."\xff\xe1".pack('n', strlen($metadata) + 2).$metadata.substr($jpeg, 2);
        $upload = fn ($bytes) => $this->call('POST', self::API.'/files', [], [], [], [
            'CONTENT_TYPE' => 'application/octet-stream', 'HTTP_X_FILE_KIND' => 'identity',
        ], $bytes);
        $file = $upload($input)->assertCreated()->json('id');
        $saved = SellerRequests::disk()->get(SellerRequests::path($buyer->id, $file));
        $this->assertFalse(str_contains($saved, 'private-marker'));
        $this->assertFalse(str_contains($saved, 'Exif'));
        $this->assertSame('image/jpeg', getimagesizefromstring($saved)['mime']);
        $upload('not an image')->assertUnprocessable();
        $upload($input.'trailing-data')->assertUnprocessable();
        $upload(substr($input, 0, -2))->assertUnprocessable();
        $upload($input.str_repeat('x', 5242881))->assertUnprocessable();
        $this->assertDatabaseCount('seller_request_files', 1);
    }

    public function test_guide_draft_is_private_and_publishing_versions_terms_once(): void
    {
        $admin = $this->user('admin');
        $admin->givePermissionTo('panel.content.update');
        $this->actingAs($admin, 'api');
        $url = '/api/v1/admin/designers/guide';
        $text = ['title' => 'Guide', 'intro' => 'Intro', 'steps' => array_fill(0, 4, 'Step'),
            'benefits' => array_fill(0, 5, 'Benefit'), 'questions' => array_fill(0, 6, 'Question'),
            'answers' => array_fill(0, 6, 'Answer'), 'terms' => 'New terms'];
        $data = ['fa' => ['title' => 'راهنما'] + $text, 'en' => $text];
        $this->postJson($url, ['published' => false] + $data)->assertOk();
        $this->getJson('/api/v1/seller-guide?locale=en')->assertOk()->assertJsonPath('guide', null);
        $this->postJson($url, ['published' => true] + $data)->assertOk()->assertJsonPath('terms.version', 2)
            ->assertJsonPath('draft', null)->assertJsonCount(2, 'terms_history');
        $this->postJson($url, ['published' => true] + $data)->assertOk()->assertJsonPath('terms.version', 2);
        $this->getJson('/api/v1/seller-guide?locale=en')->assertOk()->assertJsonPath('guide.title', 'Guide')
            ->assertJsonPath('terms', 'New terms')->assertJsonMissingPath('guide.terms');
        $data['en']['intro'] = '';
        $data['fa']['cta'] = 'درخواست تازه';
        $this->postJson($url, ['published' => true, 'revision' => 1] + $data)->assertConflict();
        $data['en']['steps'][1] = '';
        $data['fa']['steps'][1] = 'گام دوم';
        $this->postJson($url, ['published' => true] + $data)->assertOk()->assertJsonPath('terms.version', 2);
        $this->getJson('/api/v1/seller-guide?locale=en')->assertJsonPath('guide.steps.1', 'گام دوم')->assertJsonPath('guide.cta', 'درخواست تازه');
    }
}
