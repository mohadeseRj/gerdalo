<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Catalog\Models\ProductModel;
use Modules\Users\Models\User;

/** Step 27: "my designs" and ordering them again (F-290 to F-293, F-316 to F-319). */
final class AccountDesignsTest extends StudioWorkFixture
{
    private const DESIGNS = '/api/fa/v1/account/saved-designs';

    private ProductModel $model;

    private int $variant;

    private int $version;

    private User $buyer;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('catalog_print_files');
        $this->submit($this->draft);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', ['revision' => 2, 'decision' => 'approve'])->assertOk();
        $this->model = ProductModel::publishedRaw()->where('studio_generated', false)->orderBy('id')->firstOrFail();
        $this->variant = (int) $this->model->variants()->value('id');
        $this->version = (int) DB::table('design_versions')->value('id');
        $this->buyer = $this->buyer();
        app('auth')->forgetGuards();
        $this->actingAs($this->buyer, 'api');
    }

    private function buyer(): User
    {
        return User::create(['first_name' => 'Buyer', 'last_name' => 'Fixture', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
    }

    /** A gallery design confirmed in the editor and moved to the cart; returns the kept project. */
    private function kept(int $unit = 1620): string
    {
        $project = $this->postJson('/api/v1/editor-projects', ['name' => 'x'])->assertOk()->json('id');
        ob_start();
        imagepng(imagecreatetruecolor(600, 600));
        $bytes = ob_get_clean();
        $hash = hash('sha256', $bytes);
        $url = "/api/v1/editor-projects/$project";
        $this->call('PUT', "$url/assets/$hash", [], [], [], ['CONTENT_TYPE' => 'application/octet-stream'], $bytes)->assertNoContent();
        $layer = ['id' => (string) Str::uuid(), 'kind' => 'image', 'name' => 'Art', 'asset' => $hash,
            'design' => $this->version, 'x' => .5, 'y' => .5, 'width' => .9, 'height' => .9, 'angle' => 0];
        $snapshot = ['current' => 0, 'area' => 0, 'files' => [], 'items' => [
            ['slug' => $this->model->slug, 'variant' => $this->variant, 'pages' => [[$layer]], 'source' => $this->version]]];
        $this->putJson($url, ['revision' => 0, 'snapshot' => $snapshot])->assertOk();
        $this->postJson("$url/print", ['revision' => 1, 'item' => 0])->assertOk();
        $snapshot['items'][0]['approved'] = true;
        $this->putJson($url, ['revision' => 1, 'snapshot' => $snapshot])->assertOk();
        $added = $this->postJson('/api/v1/cart/designs', ['project' => $project, 'revision' => 2, 'consent' => true,
            'items' => [['index' => 0, 'expected' => $unit]]])->assertOk();
        $this->deleteJson('/api/v1/cart')->assertOk();

        return $added->json('lines.0.project_id');
    }

    private function order(string $project, int $variant, ?string $request = null)
    {
        return $this->postJson(self::DESIGNS."/$project/cart", ['variant_id' => $variant] + ($request ? ['request_id' => $request] : []));
    }

    public function test_a_gallery_design_pays_its_fee_on_every_piece_again(): void
    {
        $project = $this->kept();
        $this->getJson(self::DESIGNS)->assertOk()->assertJsonPath('data.0.id', $project)->assertJsonPath('data.0.reason', null)
            // Goods 1000, design 500, platform 100, packaging 20: the design fee is in it again.
            ->assertJsonPath('data.0.variants.0.price', 1620);
        $this->order($project, $this->variant)->assertOk();
        $this->order($project, $this->variant)->assertOk();
        $this->getJson('/api/v1/cart')->assertOk()->assertJsonPath('lines.0.quantity', 2)->assertJsonPath('lines.0.total', 3240)
            ->assertJsonPath('lines.0.project_id', $project);

        // The designer takes the permission back: "order" closes and says why.
        DB::table('studio_work_products')->update(['customizable' => false]);
        $this->getJson(self::DESIGNS)->assertOk()->assertJsonPath('data.0.variants', [])->assertJsonPath('data.0.reason', 'design');
        $this->order($project, $this->variant)->assertStatus(409)->assertJsonPath('code', 'design');
    }

    public function test_one_press_counts_once_however_often_it_is_sent(): void
    {
        $project = $this->kept();
        $press = (string) Str::uuid();
        $this->order($project, $this->variant, $press)->assertOk();
        $this->order($project, $this->variant, $press)->assertOk();
        $this->getJson('/api/v1/cart')->assertOk()->assertJsonPath('count', 1);
        $this->order($project, $this->variant, (string) Str::uuid())->assertOk();
        $this->getJson('/api/v1/cart')->assertOk()->assertJsonPath('count', 2);
    }

    public function test_another_colour_gets_its_own_copy_and_keeps_the_earlier_one(): void
    {
        $project = $this->kept();
        $blue = DB::table('catalog_variants')->insertGetId(['product_model_id' => $this->model->id, 'sku' => 'blue',
            'price_toman' => 1000, 'stock' => 3, 'is_active' => true, 'selection_enabled' => true, 'color' => 'blue']);
        $this->getJson(self::DESIGNS)->assertOk()->assertJsonCount(2, 'data.0.variants');
        $this->order($project, $blue)->assertOk();
        $line = $this->getJson('/api/v1/cart')->assertOk()->assertJsonPath('lines.0.variant_id', $blue)->json('lines.0');
        $this->assertNotSame($project, $line['project_id']);
        $this->assertSame($this->variant, $this->getJson("/api/v1/editor-projects/$project")->assertOk()->json('snapshot.items.0.variant'));
        Storage::disk('catalog_print_files')->assertExists("projects/{$line['project_id']}/print/1/0-0.png");
        Storage::disk('catalog_print_files')->assertExists("projects/{$line['project_id']}/print/1/brief.json");
        // Ordering the same colour again uses that copy.
        $this->order($project, $blue)->assertOk();
        $this->getJson('/api/v1/cart')->assertOk()->assertJsonCount(1, 'lines')->assertJsonPath('lines.0.quantity', 2);
        $this->assertSame(2, DB::table('editor_projects')->whereNotNull('kept_at')->count());
    }

    public function test_sold_out_and_foreign_variants_are_refused(): void
    {
        $project = $this->kept();
        DB::table('catalog_variants')->where('id', $this->variant)->update(['stock' => 0]);
        $this->getJson(self::DESIGNS)->assertOk()->assertJsonPath('data.0.reason', 'stock');
        $this->order($project, $this->variant)->assertStatus(409)->assertJsonPath('code', 'stock');
        $other = ProductModel::publishedRaw()->where('id', '!=', $this->model->id)->where('studio_generated', false)->firstOrFail();
        $this->order($project, (int) $other->variants()->value('id'))->assertStatus(409);
        $this->assertSame(0, DB::table('cart_lines')->whereNull('removed_at')->count());
    }

    public function test_a_design_on_a_stopped_product_still_opens_and_saves_but_is_not_sold(): void
    {
        $project = $this->kept();
        $editor = "/api/v1/editor-projects/$project";
        $copy = $this->postJson("$editor/copy")->assertOk()->json();
        $url = "/api/v1/editor-projects/{$copy['id']}";
        $slug = $this->model->slug;
        // Without a translation in this language the public page is gone, but the product is still sold.
        DB::table('catalog_raw_model_translations')->where('product_model_id', $this->model->id)->where('locale', 'en')->delete();
        $this->getJson("/api/v1/editor/$slug?locale=en")->assertNotFound();
        $this->assertGreaterThan(0, $this->getJson("$url/model/$slug?locale=en")->assertOk()->json('variants.0.stock'));
        $this->model->forceFill(['raw_status' => 'draft'])->save();

        $this->getJson("/api/v1/editor/$slug?locale=fa")->assertNotFound();
        $this->getJson("$url/model/$slug?locale=fa")->assertOk()->assertJsonPath('variants.0.id', $this->variant)
            ->assertJsonPath('variants.0.stock', 0)->assertJsonPath('model3d', null);
        // The browser sends back only its own fields, not what the server added.
        $snapshot = $copy['snapshot'];
        $item = array_intersect_key($snapshot['items'][0], array_flip(['slug', 'variant', 'pages', 'source']));
        $item['pages'][0][0] = ['x' => .4] + array_diff_key($item['pages'][0][0], ['pixelWidth' => 1, 'pixelHeight' => 1]);
        $snapshot['items'] = [$item];
        $this->putJson($url, ['revision' => $copy['revision'], 'snapshot' => $snapshot])->assertOk();
        $this->order($project, $this->variant)->assertStatus(409);

        // A product that was never in the draft cannot be saved into it while it is not sold.
        $other = ProductModel::publishedRaw()->where('id', '!=', $this->model->id)->where('studio_generated', false)->firstOrFail();
        $other->forceFill(['raw_status' => 'draft'])->save();
        $this->getJson("$url/model/{$other->slug}")->assertNotFound();
        $snapshot['items'][0]['slug'] = $other->slug;
        $this->putJson($url, ['revision' => $copy['revision'] + 1, 'snapshot' => $snapshot])->assertUnprocessable();

        app('auth')->forgetGuards();
        $this->actingAs($this->buyer(), 'api');
        $this->getJson("$url/model/$slug")->assertNotFound();
    }

    public function test_a_private_design_exists_only_for_its_owner(): void
    {
        $project = $this->kept();
        app('auth')->forgetGuards();
        $this->actingAs($this->buyer(), 'api');
        $this->getJson(self::DESIGNS)->assertOk()->assertJsonCount(0, 'data');
        $this->order($project, $this->variant)->assertNotFound();
        $this->getJson("/api/v1/editor-projects/$project")->assertNotFound();
        $this->getJson('/api/v1/editor-projects?kept=1')->assertOk()->assertJsonCount(0);
        // Nothing public names it: the listing holds published designs only.
        $listing = $this->getJson('/api/v1/catalog-listing?type=design')->assertOk()->getContent();
        $this->assertStringNotContainsString($project, $listing);
    }

    public function test_a_kept_design_can_be_offered_in_the_studio_even_when_sold_out(): void
    {
        app('auth')->forgetGuards();
        $this->actingAs($this->owner, 'api');
        $this->buyer = $this->owner;
        $project = $this->kept();
        DB::table('catalog_variants')->where('id', $this->variant)->update(['stock' => 0]);
        $this->postJson("/api/fa/v1/designer/works/import/$project")->assertOk()->assertJsonStructure(['file', 'name']);
    }
}
