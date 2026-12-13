<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Modules\Auth\Support\PermissionCatalog;
use Modules\Users\Models\User;
use Tests\TestCase;

class LocalAdminCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_refuses_to_create_an_admin_outside_local(): void
    {
        $this->app->instance('env', 'production');
        $this->artisan('local:admin')->assertFailed();
        $this->artisan('db:seed', ['--class' => \Modules\Website\WebsiteAdmin\Databases\Seeders\DefaultWebsiteAdminSeeder::class, '--force' => true])->assertSuccessful();
        $this->assertDatabaseCount('users', 0);
    }

    public function test_it_creates_a_verified_local_super_admin_without_a_source_password(): void
    {
        $this->app->instance('env', 'local');
        $this->artisan('local:admin', ['--email' => 'local-command@example.test'])->assertSuccessful();
        $admin=User::where('email','local-command@example.test')->firstOrFail();
        $this->assertTrue($admin->is_active);
        $this->assertTrue($admin->hasVerifiedEmail());
        $this->assertTrue($admin->hasRole(PermissionCatalog::SUPER_ADMIN_ROLE));
        $this->assertSame(count(PermissionCatalog::names()),$admin->getAllPermissions()->count());
    }
}
