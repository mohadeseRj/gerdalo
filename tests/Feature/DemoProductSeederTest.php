<?php

namespace Tests\Feature;

use Database\Seeders\DemoProductSeeder;
use Tests\TestCase;

class DemoProductSeederTest extends TestCase
{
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
}
