<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Catalog\Models\CatalogCollection;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\DesignFiles;

/** Step 17: the design page, the editor gallery and the protection of the original file. */
final class DesignPageTest extends StudioWorkFixture
{
    private string $slug;
    private array $models;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('catalog_print_files');
        $this->submit($this->draft);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', ['revision' => 2, 'decision' => 'approve'])->assertOk();
        $this->slug = DB::table('studio_works')->value('slug');
        $this->models = ProductModel::publishedRaw()->where('studio_generated', false)->orderBy('id')->get()->all();
        app('auth')->forgetGuards();
    }

    private function page(string $query = '')
    {
        return $this->getJson('/api/v1/design-pages/'.$this->slug.'?locale=fa'.$query);
    }

    public function test_page_shows_allowed_models_prices_and_chosen_combination(): void
    {
        $this->assertSame('art-1', $this->slug);
        [$one, $two] = $this->models;
        $page = $this->page('&products='.$one->slug.':'.$one->variants()->value('id').',missing')->assertOk()
            ->assertJsonPath('available', true)->assertJsonCount(2, 'models')->assertJsonPath('removed', ['missing']);
        $models = array_column($page->json('models'), null, 'slug');
        $this->assertTrue($models[$one->slug]['picked']);
        $this->assertFalse($models[$two->slug]['picked']);
        // Production 1000 + design 500 + platform 100 + packaging 20.
        $this->assertSame(1620, $models[$one->slug]['price']);
        $this->getJson('/api/v1/catalog-listing?type=design')->assertOk()->assertJsonPath('data.0.slug', $this->slug);
        $this->getJson('/api/v1/catalog-listing?type=design&model=nothing')->assertOk()->assertJsonPath('total', 0);
        $this->getJson('/api/v1/raw-products/'.$one->slug.'/page')->assertOk()->assertJsonPath('designs.0.slug', $this->slug);
    }

    public function test_page_names_the_designers_collections_that_hold_its_products(): void
    {
        $work = DB::table('studio_works')->first();
        $product = DB::table('products')->where('designer_id', $work->designer_id)->where('status', 'published')->value('id');
        // A collection's address lives under the designer's public page.
        $this->owner->translations()->updateOrCreate(['locale' => 'fa'],
            ['entity_type' => 'designer', 'name' => 'Sara', 'slug' => 'sara', 'status' => 'published']);
        $collection = CatalogCollection::create(['designer_id' => $work->designer_id, 'is_active' => true]);
        $collection->forceFill(['published_at' => now()])->save();
        $collection->translations()->create(['locale' => 'fa', 'name' => 'Winter', 'slug' => 'winter', 'status' => 'published']);
        $collection->products()->attach($product, ['position' => 0]);

        $this->page()->assertOk()->assertJsonCount(1, 'collections')->assertJsonPath('collections.0.name', 'Winter');
    }

    public function test_public_responses_never_contain_the_original_and_the_shown_copy_is_marked(): void
    {
        $version = DB::table('design_versions')->first();
        $body = $this->page()->getContent().$this->getJson('/api/v1/editor/'.$this->models[0]->slug.'/designs')->getContent();
        $this->assertStringNotContainsString($version->original_path, $body);
        $this->assertStringNotContainsString($version->preview_path, $body);
        $shown = $this->get('/api/v1/studio-gallery/'.$version->id)->assertOk()->streamedContent();
        $this->assertNotSame(Storage::disk(DesignFiles::DISK)->get($version->preview_path), $shown);
    }

    public function test_editor_gallery_follows_the_permission_and_the_page_states(): void
    {
        $model = $this->models[0];
        $path = '/api/v1/editor/'.$model->slug.'/designs';
        $this->getJson($path)->assertOk()->assertJsonCount(1)->assertJsonPath('0.price', 506)
            ->assertJsonPath('0.layout.x', 0.5)->assertJsonPath('0.width', 600);
        DB::table('studio_work_products')->update(['customizable' => false]);
        $this->getJson($path)->assertOk()->assertJsonCount(0);
        $this->page()->assertOk()->assertJsonPath('available', false)->assertJsonCount(2, 'ready');
        DB::table('users')->where('id', $this->owner->id)->update(['is_active' => false]);
        $this->page()->assertNotFound();
    }

    public function test_one_design_fee_for_both_sides_print_uses_the_original_and_lost_permission_blocks_it(): void
    {
        $model = $this->models[0];
        $version = DB::table('design_versions')->value('id');
        $variant = $model->variants()->value('id');
        $this->postJson('/api/v1/catalog/quote', ['items' => [['variant_id' => $variant, 'quantity' => 1,
            'areas' => [0], 'design_ids' => [$version, $version]]]])->assertOk()->assertJsonPath('total', 1620);

        $key = str_repeat('a', 64);
        $headers = ['X-Editor-Key' => $key];
        $project = $this->withHeaders($headers)->postJson('/api/v1/editor-projects', ['name' => 'x'])->assertOk()->json('id');
        ob_start();
        imagepng(imagecreatetruecolor(20, 20));
        $bytes = ob_get_clean();
        $hash = hash('sha256', $bytes);
        $this->call('PUT', "/api/v1/editor-projects/$project/assets/$hash", [], [], [],
            ['HTTP_X_EDITOR_KEY' => $key, 'CONTENT_TYPE' => 'application/octet-stream'], $bytes)->assertNoContent();
        $layer = ['id' => '6f1c1d0e-8f0c-4d5e-9d7e-111111111111', 'kind' => 'image', 'name' => 'Art', 'asset' => $hash,
            'design' => $version, 'x' => .5, 'y' => .5, 'width' => .9, 'height' => .9, 'angle' => 0];
        $snapshot = ['current' => 0, 'area' => 0, 'files' => [], 'items' => [
            ['slug' => $model->slug, 'variant' => $variant, 'pages' => [[$layer]], 'source' => $version]]];
        $url = "/api/v1/editor-projects/$project";
        $this->withHeaders($headers)->putJson($url, ['revision' => 0, 'snapshot' => array_replace_recursive($snapshot,
            ['items' => [['pages' => [[['color' => '#000000']]]]]])])->assertUnprocessable();
        $this->withHeaders($headers)->putJson($url, ['revision' => 0, 'snapshot' => $snapshot])->assertOk()
            ->assertJsonPath('snapshot.items.0.pages.0.0.pixelWidth', 600);
        // 600 px over 90 mm is printable; the 20 px asset held by the browser is not what gets printed.
        $this->withHeaders($headers)->postJson("$url/print", ['revision' => 1])->assertOk();
        $disk = Storage::disk('catalog_print_files');
        $this->assertTrue($disk->exists("projects/$project/print/1/0-0.proof.png"));
        $this->assertSame([600, 600], array_slice(getimagesizefromstring($disk->get("projects/$project/print/1/0-0.png")), 0, 2));

        DB::table('studio_work_products')->update(['customizable' => false]);
        $this->withHeaders($headers)->postJson("$url/print", ['revision' => 1])->assertUnprocessable();
        // The saved draft stays editable, but the design cannot be added to a new one.
        $snapshot['items'][0]['pages'][0][0]['x'] = .4;
        $this->withHeaders($headers)->putJson($url, ['revision' => 1, 'snapshot' => $snapshot])->assertOk();
        $other = $this->withHeaders($headers)->postJson('/api/v1/editor-projects', ['name' => 'y'])->assertOk()->json('id');
        $this->call('PUT', "/api/v1/editor-projects/$other/assets/$hash", [], [], [],
            ['HTTP_X_EDITOR_KEY' => $key, 'CONTENT_TYPE' => 'application/octet-stream'], $bytes)->assertNoContent();
        $this->withHeaders($headers)->putJson("/api/v1/editor-projects/$other", ['revision' => 0, 'snapshot' => $snapshot])->assertUnprocessable();
    }
}
