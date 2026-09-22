<?php

namespace Modules\Website\SEO\Databases\Seeders;

use Illuminate\Database\Seeder;
use Modules\Website\SEO\Models\SeoSetting;

class SeoSettingsSeeder extends Seeder
{
    public function run(): void
    {
        if (SeoSetting::exists()) {
            return;
        }
        SeoSetting::create([
            'sitename' => '',
            'sitename_separator' => '|',
            'sitename_position' => SeoSetting::SITENAME_POSITION_END,
        ]);
    }
}
