<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $this->call([
            \Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder::class,
            \Modules\Website\WebsiteAdmin\Databases\Seeders\DefaultWebsiteAdminSeeder::class,
        ]);
    }
}
