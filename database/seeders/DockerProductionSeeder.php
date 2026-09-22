<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DockerProductionSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(DatabaseSeeder::class);
    }
}
