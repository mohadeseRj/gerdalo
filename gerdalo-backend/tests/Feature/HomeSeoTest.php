<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** F-016: each language version of the home page has its own title and description. */
final class HomeSeoTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_untouched_home_page_is_described_in_each_language(): void
    {
        $this->getJson('/api/fa/v1/seo?page=homepage')->assertOk()
            ->assertJsonPath('data.seo_title_raw', 'زندگیت رو همون‌طور که دوست داری دیزاین کن')
            ->assertJsonPath('data.seo_description', 'از اولین قهوه‌ی صبح تا چیزهایی که هر روز همراهتن؛ بذار یه تکه از دنیای تو باشن.');
        $this->getJson('/api/en/v1/seo?page=homepage')->assertOk()
            ->assertJsonPath('data.seo_title_raw', 'Create and sell custom products');
    }

    public function test_texts_written_in_the_panel_are_kept(): void
    {
        DB::table('seo_static_pages')->where('slug', 'homepage')->update(['seo_title' => 'گردالو', 'seo_description' => 'متن ادمین']);

        $this->getJson('/api/fa/v1/seo?page=homepage')->assertOk()
            ->assertJsonPath('data.seo_title_raw', 'گردالو')->assertJsonPath('data.seo_description', 'متن ادمین');
    }
}
