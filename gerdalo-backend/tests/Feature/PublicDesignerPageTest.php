<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Services\SalesRanking;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Website\Contact\Models\Contact;

/** Public designer directory and page on top of real studio works (F-074, F-429 to F-443). */
final class PublicDesignerPageTest extends StudioWorkFixture
{
    private const DESIGNERS = '/api/v1/designers';

    private string $slug;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner->translations()->updateOrCreate(['locale' => 'fa'], ['entity_type' => 'designer', 'name' => 'Sara',
            'slug' => $this->slug = 'sara-'.$this->owner->id, 'description' => '<p>Calm lines</p>',
            'status' => 'published', 'published_at' => now()]);
        $this->owner->forceFill(['artist_specialties' => ['logo', 'pattern', 'character', 'other'],
            'artist_links' => ['https://a.test', 'https://b.test'], 'guide_consent' => false])->save();
    }

    public function test_tabs_counts_sorting_tags_and_privacy_of_a_published_work(): void
    {
        $this->publish(['tags' => ['کوهستان', 'Blue']]);

        $page = $this->getJson(self::DESIGNERS.'/'.$this->slug)->assertOk()
            ->assertJsonPath('data.totals', ['products' => 2, 'designs' => 1])
            ->assertJsonPath('data.counts.collections', 0)
            ->assertJsonPath('data.profile.specialties', ['logo', 'pattern', 'character'])
            ->assertJsonPath('data.seo.title', 'Sara')->assertJsonPath('data.seo.description', 'Calm lines')
            ->assertJsonPath('data.seo.indexable', true);
        $works = $this->getJson(self::DESIGNERS.'/'.$this->slug.'/works?tab=products&sort=price_desc')->assertOk()
            ->assertJsonPath('data.total', 2)->assertJsonPath('data.data.0.kind', 'ready');
        $designs = $this->getJson(self::DESIGNERS.'/'.$this->slug.'/works?tab=designs&sort=bestseller')->assertOk()
            ->assertJsonPath('data.total', 1)->assertJsonPath('data.data.0.kind', 'design')->assertJsonPath('data.categories', []);
        foreach ([$page, $works, $designs] as $response) {
            $this->assertDoesNotMatchRegularExpression(
                '/"(sold|designer_share_toman|email|phone|first_name|last_name|views|income)"/', $response->getContent());
            $this->assertStringNotContainsString($this->owner->email, $response->getContent());
        }

        $this->getJson(self::DESIGNERS.'/'.$this->slug.'?tag=blue')->assertOk()->assertJsonPath('data.tag', 'Blue')
            ->assertJsonPath('data.counts.products', 2);
        $this->getJson(self::DESIGNERS.'/'.$this->slug.'/works?tab=designs&tag='.urlencode('کوهستان'))->assertOk()
            ->assertJsonPath('data.total', 1);
        // A removed tag, or one only another designer has, filters nothing (F-441, F-442).
        $this->getJson(self::DESIGNERS.'/'.$this->slug.'?tag=gone')->assertOk()->assertJsonPath('data.tag', null)
            ->assertJsonPath('data.counts.products', 2);
        $this->getJson(self::DESIGNERS.'/'.$this->slug.'/works?tab=unknown')->assertUnprocessable();
    }

    public function test_directory_and_guide_cards_hide_nobody_for_the_guide_switch(): void
    {
        $this->publish();

        // The guide switch is off: the designer is still in the directory (step 30 done-criteria).
        $this->getJson(self::DESIGNERS)->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.designs_count', 1)->assertJsonPath('data.0.specialties', ['logo', 'pattern'])
            ->assertJsonCount(1, 'data.0.samples');
        $this->getJson('/api/v1/seller-guide')->assertOk()->assertJsonCount(0, 'cards');
        $this->owner->forceFill(['guide_consent' => true])->save();
        // Fewer than three eligible designers: the row stays hidden (F-074).
        $this->getJson('/api/v1/seller-guide')->assertOk()->assertJsonCount(0, 'cards');
    }

    public function test_stopping_hides_the_page_and_reactivation_brings_the_same_address_back(): void
    {
        $this->publish();
        foreach ([['designer_status' => DesignerAccess::DISABLED], ['designer_status' => DesignerAccess::APPROVED, 'is_active' => false]] as $change) {
            $this->owner->forceFill($change)->save();
            $this->getJson(self::DESIGNERS.'/'.$this->slug)->assertNotFound();
            $this->getJson(self::DESIGNERS)->assertOk()->assertJsonPath('total', 0);
        }
        $this->owner->forceFill(['is_active' => true])->save();
        $this->getJson(self::DESIGNERS.'/'.$this->slug)->assertOk()->assertJsonPath('data.totals.products', 2);
    }

    public function test_a_published_new_name_moves_the_address_and_the_old_one_forwards(): void
    {
        $this->admin->givePermissionTo(['designers.view', 'designers.profile.update', 'designers.profile.publish']);
        $this->actingAs($this->admin, 'api');
        $url = '/api/v1/admin/designers/'.$this->owner->id.'/profile';
        $version = $this->owner->fresh()->designer_profile_version;
        $this->putJson($url, ['version' => $version, 'translations' => ['fa' => ['name' => 'Sara Nik', 'status' => 'published']]])
            ->assertOk()->assertJsonPath('data.translations.fa.slug', 'sara-nik-'.$this->owner->id);
        $this->getJson(self::DESIGNERS.'/'.$this->slug)->assertOk()
            ->assertJsonPath('data', ['redirect' => 'sara-nik-'.$this->owner->id]);

        // An address the admin types stays, and the one before it forwards too (F-443).
        $this->putJson($url, ['version' => $version + 1, 'translations' => ['fa' => ['slug' => 'sara-art', 'status' => 'published']]])
            ->assertOk()->assertJsonPath('data.translations.fa.slug', 'sara-art');
        foreach ([$this->slug, 'sara-nik-'.$this->owner->id] as $old) {
            $this->getJson(self::DESIGNERS.'/'.$old)->assertOk()->assertJsonPath('data.redirect', 'sara-art');
        }
        $this->putJson($url, ['version' => $version + 2, 'translations' => ['fa' => ['name' => 'Sara N', 'status' => 'published']]])
            ->assertOk()->assertJsonPath('data.translations.fa.slug', 'sara-art');
        $this->getJson(self::DESIGNERS.'/never-existed')->assertNotFound();
    }

    public function test_admin_search_texts_replace_the_automatic_ones(): void
    {
        Storage::fake('public');
        $this->admin->givePermissionTo(['designers.view', 'designers.profile.update']);
        $this->actingAs($this->admin, 'api');
        $url = '/api/v1/admin/designers/'.$this->owner->id.'/seo';
        $image = $this->post('/api/v1/admin/designers/seo-image', ['image' => UploadedFile::fake()->image('share.png', 60, 40)],
            ['Accept' => 'application/json'])->assertCreated()->json('url');
        $this->putJson($url, ['seo' => ['fa' => ['title' => 'عنوان', 'description' => 'توضیح', 'image' => $image]]])
            ->assertOk()->assertJsonPath('data.fa.title', 'عنوان');
        $this->getJson(self::DESIGNERS.'/'.$this->slug)->assertOk()
            ->assertJsonPath('data.seo', ['title' => 'عنوان', 'description' => 'توضیح', 'image' => $image, 'indexable' => false]);
        $this->putJson($url, ['seo' => ['fa' => ['image' => 'https://elsewhere.test/x.png']]])->assertUnprocessable();
        $this->putJson($url, ['seo' => ['fa' => ['title' => '']]])->assertOk();
        $this->getJson(self::DESIGNERS.'/'.$this->slug)->assertOk()->assertJsonPath('data.seo.title', 'Sara');
        $this->actingAs($this->owner, 'api')->putJson($url, ['seo' => ['fa' => ['title' => 'x']]])->assertForbidden();
    }

    public function test_popular_order_counts_units_of_paid_orders_once(): void
    {
        $this->publish();
        $product = DB::table('studio_work_products')->first();
        $variant = DB::table('catalog_variants')->whereNotNull('source_variant_id')->value('source_variant_id');
        $line = ['product_id' => $product->product_id, 'source_variant_id' => $variant, 'quantity' => 3];
        $this->paidOrder($line, 'delivered');
        $this->paidOrder(['quantity' => 5] + $line, 'cancelled');
        app(SalesRanking::class)->refresh();

        $this->assertSame(3, SalesRanking::units('designer')[$this->owner->id] ?? 0);
        $this->getJson(self::DESIGNERS.'?sort=popular')->assertOk()->assertJsonPath('data.0.slug', $this->slug);
    }

    public function test_report_link_stores_the_artist_name_with_the_message(): void
    {
        $this->postJson('/api/fa/v1/contact', ['name' => 'Buyer', 'email' => 'buyer@example.test', 'body' => 'Report',
            'designer' => $this->slug])->assertCreated();
        $this->assertSame('Sara', Contact::query()->latest('id')->value('designer_name'));
    }

    private function publish(array $change = []): void
    {
        $this->submit($change + $this->draft);
        $this->actingAs($this->admin, 'api');
        $this->postJson(self::ADMIN.'/1/decision', ['revision' => 2, 'decision' => 'approve'])->assertOk();
        $this->getJson(self::DESIGNERS)->assertOk();
    }

    private function paidOrder(array $line, string $status): void
    {
        $order = DB::table('orders')->insertGetId($this->row('orders', ['user_id' => $this->owner->id, 'status' => $status, 'paid_at' => now()->subDay()]));
        DB::table('order_lines')->insert($this->row('order_lines', $line + [
            'order_id' => $order, 'cart_line_id' => (string) \Illuminate\Support\Str::uuid(),
        ]));
    }

    /** Fills the required columns this test does not care about. */
    private function row(string $table, array $values): array
    {
        foreach (Schema::getColumns($table) as $column) {
            ['name' => $name, 'type_name' => $type] = $column;
            if ($column['nullable'] || $column['auto_increment'] || $column['default'] !== null || array_key_exists($name, $values)) continue;
            $values[$name] = str_contains(strtolower($type), 'int') ? 1 : (str_contains($name, '_at') ? now() : (str_contains($type, 'text') ? '{}' : 'x')); // MariaDB checks JSON columns
        }

        return $values;
    }
}
