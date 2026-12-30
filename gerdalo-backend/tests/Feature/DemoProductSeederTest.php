<?php

namespace Tests\Feature;

use Database\Seeders\DemoProductSeeder;
use Database\Seeders\DemoTaxonomySeeder;
use Tests\TestCase;

class DemoProductSeederTest extends TestCase
{
    public function test_taxonomy_demo_refuses_production_before_database_access(): void
    {
        $this->app->instance('env', 'production');
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('only in local');
        (new DemoTaxonomySeeder)->run();
    }

    public function test_demo_refuses_production_before_database_access(): void
    {
        $this->app->instance('env', 'production');
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('only in local');
        (new DemoProductSeeder)->run();
    }

    public function test_demo_refuses_testing_environment(): void
    {
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('only in local');
        (new DemoProductSeeder)->run();
    }

    public function test_local_environment_does_not_allow_a_remote_database(): void
    {
        $this->app->instance('env', 'local');
        config(['database.default' => 'mysql', 'database.connections.mysql.host' => 'example.invalid']);
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('loopback');
        (new DemoProductSeeder)->run();
    }

    public function test_local_environment_does_not_allow_sqlite(): void
    {
        $this->app->instance('env', 'local');
        config(['database.default' => 'sqlite']); // the suite itself may run on MariaDB
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('loopback');
        (new DemoProductSeeder)->run();
    }
}
