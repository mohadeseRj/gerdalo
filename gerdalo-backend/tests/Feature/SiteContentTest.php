<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
use Modules\Users\Models\User;
use Tests\TestCase;

class SiteContentTest extends TestCase
{
    use RefreshDatabase;

    private const ADMIN = '/api/v1/website/site-content/home';

    public function test_drafts_reach_the_site_only_after_publishing_and_blank_english_falls_back(): void
    {
        $this->getJson('/api/v1/site-content/home?locale=en')->assertOk()
            ->assertJsonPath('steps.0', 'Pick your product')->assertJsonMissingPath('featured')
            ->assertJsonCount(6, 'hero.slides')->assertJsonCount(5, 'studio.products');
        $this->getJson(self::ADMIN)->assertUnauthorized();
        $this->actingAs($this->admin(), 'api');
        $content = $this->getJson(self::ADMIN)->assertOk()->json('draft');
        $content['steps'][0] = ['fa' => 'قدم تازه', 'en' => null];
        $this->putJson(self::ADMIN, ['version' => 1, 'content' => $content])->assertOk()->assertJsonPath('version', 2);
        $this->getJson('/api/v1/site-content/home?locale=fa')->assertJsonPath('steps.0', 'محصولت رو انتخاب کن');
        $this->getJson(self::ADMIN.'/preview?locale=en')->assertJsonPath('steps.0', 'قدم تازه');
        $this->putJson(self::ADMIN, ['version' => 1, 'content' => $content])->assertConflict();
        $this->postJson(self::ADMIN.'/publish', ['version' => 2])->assertOk();
        $this->getJson('/api/v1/site-content/home?locale=en')->assertJsonPath('steps.0', 'قدم تازه')
            ->assertJsonPath('studio.products.0.id', 'mug');
        $content['hero']['slides'] = ['https://elsewhere.test/a.webp'];
        $this->putJson(self::ADMIN, ['version' => 2, 'content' => $content])->assertUnprocessable();
    }

    public function test_uploaded_images_are_served_and_footer_links_must_be_https(): void
    {
        Storage::fake('public');
        $this->actingAs($this->admin(), 'api');
        $url = $this->post('/api/v1/website/site-content/media', ['image' => UploadedFile::fake()->image('slide.png', 40, 30)],
            ['Accept' => 'application/json'])->assertCreated()->json('url');
        $this->get($url)->assertOk()->assertHeader('Content-Type', 'image/webp');
        $footer = '/api/v1/website/site-content/footer';
        $content = $this->getJson($footer)->json('draft');
        $content['badges']['enamad'] = 'javascript:alert(1)';
        $this->putJson($footer, ['version' => 1, 'content' => $content])->assertUnprocessable();
        $content['badges']['enamad'] = 'https://trustseal.example/check';
        $content['social']['bale'] = 'https://bale.example/gerdalo';
        $this->putJson($footer, ['version' => 1, 'content' => $content])->assertOk();
        $this->getJson($footer.'/preview')->assertJsonPath('social.bale', 'https://bale.example/gerdalo');
        $this->postJson($footer.'/publish', ['version' => 2])->assertOk();
        $this->getJson('/api/v1/site-content/footer?locale=fa')->assertJsonPath('social.bale', 'https://bale.example/gerdalo');
    }

    public function test_a_design_needs_permission_and_a_third_published_product(): void
    {
        $designer = User::create(['email' => 'artist@example.test', 'first_name' => 'A', 'last_name' => 'B',
            'type' => 'customer', 'user_type' => User::USER_TYPE_BASIC, 'password' => bcrypt('test'), 'is_active' => true]);
        $designer->forceFill(['designer_status' => 'approved'])->save();
        $work = DB::table('studio_works')->insertGetId(['designer_id' => $designer->id, 'name' => 'گل', 'slug' => 'gol-1', 'status' => 'published',
            'draft' => '{}', 'approved' => '{}', 'created_at' => now(), 'updated_at' => now()]);
        $this->link($work, $designer->id, 1);
        $this->link($work, $designer->id, 2);
        $this->actingAs($this->admin(), 'api');
        $content = $this->getJson(self::ADMIN)->assertJsonPath('candidates.0.reason', 'products')->json('draft');
        $content['featured'] = [$work];
        $this->putJson(self::ADMIN, ['version' => 1, 'content' => $content])->assertUnprocessable();

        $third = $this->link($work, $designer->id, 3);
        $this->getJson(self::ADMIN)->assertJsonPath('candidates.0.reason', null);
        $this->putJson(self::ADMIN, ['version' => 1, 'content' => $content])->assertOk();
        // A draft that stopped qualifying after it was saved cannot be published.
        DB::table('products')->where('id', $third)->update(['status' => 'draft']);
        $this->postJson(self::ADMIN.'/publish', ['version' => 2])->assertUnprocessable();
        DB::table('products')->where('id', $third)->update(['status' => 'published']);
        $this->getJson('/api/v1/home-designs?locale=fa')->assertExactJson([]);
        $this->postJson(self::ADMIN.'/publish', ['version' => 2])->assertOk();
        $this->getJson('/api/v1/home-designs?locale=fa')->assertJsonPath('0.id', $work)->assertJsonPath('0.slug', 'gol-1')->assertJsonCount(3, '0.products');

        DB::table('products')->where('id', $third)->update(['status' => 'draft']);
        $this->getJson('/api/v1/home-designs?locale=fa')->assertExactJson([]);
        DB::table('products')->where('id', $third)->update(['status' => 'published']);
        $designer->forceFill(['designer_status' => 'disabled'])->save();
        $this->getJson('/api/v1/home-designs?locale=fa')->assertExactJson([]);
    }

    private function link(int $work, int $designer, int $index): int
    {
        $category = DB::table('catalog_categories')->insertGetId(['name' => "c$index", 'slug' => "c$index"]);
        $model = DB::table('product_models')->insertGetId(['category_id' => $category, 'name' => "m$index", 'slug' => "m$index"]);
        $product = DB::table('products')->insertGetId(['product_model_id' => $model, 'designer_id' => $designer,
            'name' => "p$index", 'slug' => "p$index", 'status' => 'published', 'published_at' => now()->subDay(),
            'main_image_url' => "/storage/p$index.webp"]);
        DB::table('studio_work_products')->insert(['studio_work_id' => $work, 'product_model_id' => $model, 'product_id' => $product,
            'customizable' => true, 'snapshot' => json_encode(['name' => 'گل'])]);

        return $product;
    }

    private function admin(): User
    {
        $this->seed(RolesAndPermissionsSeeder::class);
        $admin = User::create(['identifier' => 'CONTENTADMIN', 'first_name' => 'Content', 'last_name' => 'Admin',
            'email' => 'content-admin@example.test', 'password' => bcrypt('test-password'),
            'type' => User::TYPE_ADMIN, 'user_type' => User::USER_TYPE_ADMIN, 'is_active' => true]);
        $admin->givePermissionTo('pages.view', 'pages.update');

        return $admin->fresh();
    }
}
