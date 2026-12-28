<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Modules\Users\Models\User;
use Tests\TestCase;

/** The editor tells its refusals apart by code, so the codes must survive with debugging off. */
final class EditorErrorCodeTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/v1/editor-projects';

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.debug' => false]);
        $this->actingAs(User::create(['first_name' => 'Buyer', 'last_name' => 'Fixture', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]), 'api');
    }

    public function test_a_sixth_draft_answers_with_the_capacity_code(): void
    {
        for ($i = 0; $i < 5; $i++) $this->postJson(self::API, ['name' => 'طرح'])->assertOk();
        $this->postJson(self::API, ['name' => 'طرح'])->assertStatus(409)->assertJsonPath('code', 'capacity');
    }

    public function test_an_old_revision_answers_with_the_conflict_code(): void
    {
        $id = $this->postJson(self::API, ['name' => 'طرح'])->assertOk()->json('id');
        $this->patchJson(self::API."/$id", ['name' => 'تازه', 'revision' => 7])
            ->assertStatus(409)->assertJsonPath('code', 'conflict');
    }
}
