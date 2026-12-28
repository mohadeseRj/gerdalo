<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;
use Tests\TestCase;

final class CartTest extends TestCase
{
    use PublishesCatalogFixtures, RefreshDatabase;

    private const API = '/api/v1/cart';

    private const GUEST = ['X-Cart-Key' => 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'];

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('catalog_print_files');
        $this->travelTo(Carbon::parse('2026-12-29 12:00:00'));
    }

    private function buyer(): User
    {
        return User::create(['first_name' => 'Buyer', 'last_name' => 'Fixture', 'type' => 'customer',
            'is_active' => true, 'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
    }

    private function signIn(?User $user = null): User
    {
        $user ??= $this->buyer();
        $this->actingAs($user, 'api');

        return $user;
    }

    /** A published ready product fed by its own stock. */
    private function product(string $slug, int $stock, int $price = 100000, array $rates = []): array
    {
        $category = Category::firstOrCreate(['slug' => 'mug'], ['name' => 'Mug', 'is_active' => true]);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => $slug, 'slug' => $slug.'-model']);
        $model->forceFill(['price_ready' => true, 'price_revision' => 1])->save();
        DB::table('catalog_price_versions')->insert(['model_id' => $model->id, 'revision' => 1, 'editor' => 'test',
            'created_at' => now(), 'rates' => json_encode($rates + [
                'production' => [['from' => 1, 'amount' => $price]], 'design' => [], 'platform' => [['from' => 1, 'amount' => 0]],
                'packaging' => [['from' => 1, 'amount' => 0]], 'rate' => 0, 'factor' => 100, 'include_print' => false, 'additions' => [],
            ])]);
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => $slug,
            'price_toman' => $price, 'stock' => $stock, 'is_active' => true, 'selection_enabled' => true, 'color' => 'مشکی']);
        $product = DB::table('products')->insertGetId(['product_model_id' => $model->id, 'name' => $slug, 'title' => $slug,
            'slug' => $slug, 'description' => 'd', 'status' => 'published', 'is_visible' => true, 'published_at' => now()->subDay()]);
        $this->publishProductFixture($product);
        DB::table('catalog_price_cards')->insert(['product_id' => $product, 'variant_id' => $variant, 'unit' => $price]);

        return ['product_id' => $product, 'variant_id' => $variant, 'expected' => $price];
    }

    private function add(array $item, array $headers = [])
    {
        return $this->postJson(self::API, $item, $headers);
    }

    private function at(string $time): void
    {
        $this->travelTo(Carbon::parse("2026-12-29 $time:00"));
    }

    private function reserved(array $item): int
    {
        return (int) DB::table('catalog_variants')->where('id', $item['variant_id'])->value('reserved_stock');
    }

    /** F-014, step by step. */
    public function test_each_line_keeps_its_own_deadline(): void
    {
        $mug = $this->product('mug', 10);
        $shirt = $this->product('shirt', 10);
        $line = $this->add($mug, self::GUEST)->assertOk()->assertJsonPath('count', 1)
            ->assertJsonPath('lines.0.expires_at', '2026-12-29T12:30:00Z')->json('line');

        $this->at('12:10');
        $this->add($shirt, self::GUEST)->assertOk();
        $this->add($shirt, self::GUEST)->assertOk()->assertJsonPath('count', 3)
            ->assertJsonPath('lines.1.expires_at', '2026-12-29T12:40:00Z')->assertJsonPath('lines.0.expires_at', '2026-12-29T12:30:00Z');

        $this->at('12:20');
        $this->putJson(self::API."/$line", ['quantity' => 3], self::GUEST)->assertOk()->assertJsonPath('count', 5)
            ->assertJsonPath('lines.0.expires_at', '2026-12-29T12:50:00Z');

        $this->at('12:40');
        $this->getJson(self::API, self::GUEST)->assertOk()->assertJsonPath('count', 3)
            ->assertJsonPath('removed.0.reason', 'expired')->assertJsonPath('removed.0.name', 'shirt');
        // Lowering the quantity does not move the deadline.
        $this->putJson(self::API."/$line", ['quantity' => 2], self::GUEST)->assertOk()
            ->assertJsonPath('lines.0.expires_at', '2026-12-29T12:50:00Z');

        $this->at('12:50');
        $this->getJson(self::API, self::GUEST)->assertOk()->assertJsonPath('count', 0)->assertJsonCount(0, 'lines');
    }

    public function test_quantity_is_capped_price_is_checked_and_removal_can_be_undone(): void
    {
        $mug = $this->product('mug', 2);
        $this->add(['expected' => 1] + $mug, self::GUEST)->assertStatus(409)->assertJsonPath('code', 'price')
            ->assertJsonPath('price', 100000);
        $this->add($mug, self::GUEST)->assertOk();
        $line = $this->add($mug, self::GUEST)->assertOk()->assertJsonPath('lines.0.max', 2)->json('line');
        $this->add($mug, self::GUEST)->assertStatus(409)->assertJsonPath('code', 'stock');
        $this->putJson(self::API."/$line", ['quantity' => 3], self::GUEST)->assertStatus(409);

        $this->at('12:10');
        $this->deleteJson(self::API."/$line", [], self::GUEST)->assertOk()->assertJsonPath('count', 0)->assertJsonCount(0, 'removed');
        $this->postJson(self::API."/$line/restore", [], self::GUEST)->assertOk()->assertJsonPath('count', 2)
            ->assertJsonPath('lines.0.expires_at', '2026-12-29T12:30:00Z');

        // Another browser never sees or changes this cart.
        $other = ['X-Cart-Key' => str_repeat('b', 64)];
        $this->getJson(self::API, $other)->assertOk()->assertJsonPath('count', 0);
        $this->putJson(self::API."/$line", ['quantity' => 1], $other)->assertStatus(410);

        // Adding again after the deadline starts a new one.
        $this->at('13:00');
        $this->getJson(self::API, self::GUEST)->assertJsonPath('removed.0.id', $line);
        $this->postJson(self::API."/$line/restore", [], self::GUEST)->assertOk()->assertJsonPath('count', 2)
            ->assertJsonPath('lines.0.expires_at', '2026-12-29T13:30:00Z');
    }

    public function test_tier_price_follows_every_change_and_admin_price_change_is_marked(): void
    {
        $mug = $this->product('mug', 10, 100000, ['production' => [['from' => 1, 'amount' => 100000], ['from' => 3, 'amount' => 80000]],
            'packaging' => [['from' => 1, 'amount' => 0], ['from' => 3, 'amount' => 0]]]);
        $line = $this->add($mug, self::GUEST)->json('line');
        $this->putJson(self::API."/$line", ['quantity' => 3], self::GUEST)->assertOk()
            ->assertJsonPath('lines.0.unit', 80000)->assertJsonPath('lines.0.total', 240000)
            ->assertJsonPath('lines.0.saving_percent', 20)->assertJsonPath('lines.0.price_changed', false)
            ->assertJsonPath('summary.total', 240000);

        DB::table('products')->where('id', $mug['product_id'])->update(['discount_percent' => 10]);
        $this->getJson(self::API, self::GUEST)->assertJsonPath('lines.0.price_changed', true)
            ->assertJsonPath('lines.0.unit', 72000)->assertJsonPath('summary.discount', 24000);

        DB::table('products')->where('id', $mug['product_id'])->update(['is_visible' => false]);
        $this->getJson(self::API, self::GUEST)->assertJsonPath('lines.0.problem', 'stopped')->assertJsonPath('summary.total', 0)
            ->assertJsonPath('count', 3);
    }

    public function test_sign_in_merges_both_carts_without_new_time(): void
    {
        $mug = $this->product('mug', 10);
        $user = $this->buyer();
        $this->add($mug, self::GUEST);
        $this->add($mug, self::GUEST);
        $this->at('12:10');
        $this->signIn($user);
        $this->add($mug)->assertOk();
        $this->at('12:15');
        $this->postJson(self::API.'/merge', [], self::GUEST)->assertOk()->assertJsonCount(1, 'lines')
            ->assertJsonPath('lines.0.quantity', 3)->assertJsonPath('lines.0.expires_at', '2026-12-29T12:40:00Z');
        $this->assertSame(0, DB::table('cart_lines')->whereNotNull('guest_hash')->count());
    }

    public function test_reservation_is_shared_never_extended_and_releases_stock(): void
    {
        $mug = $this->product('mug', 5);
        $bag = $this->product('bag', 5);
        $this->signIn();
        $line = $this->add($mug)->json('line');
        $this->at('12:10');
        $this->add($bag);

        $this->at('12:25');
        $this->postJson(self::API.'/reserve')->assertOk()->assertJsonPath('reservation.expires_at', '2026-12-29T12:55:00Z')
            ->assertJsonPath('lines.0.expires_at', '2026-12-29T12:55:00Z')->assertJsonPath('lines.1.expires_at', '2026-12-29T12:55:00Z');
        $this->assertSame(1, $this->reserved($mug));
        $this->assertSame(1, $this->reserved($bag));

        $this->at('12:35');
        $this->putJson(self::API."/$line", ['quantity' => 4])->assertOk()->assertJsonPath('lines.0.expires_at', '2026-12-29T12:55:00Z')
            ->assertJsonPath('lines.0.max', 5);
        $this->assertSame(4, $this->reserved($mug));
        $this->putJson(self::API."/$line", ['quantity' => 2])->assertOk();
        $this->assertSame(2, $this->reserved($mug));
        $this->postJson(self::API.'/reserve')->assertOk()->assertJsonPath('reservation.expires_at', '2026-12-29T12:55:00Z');

        $this->at('12:55');
        app(\Modules\Catalog\Services\Cart::class)->sweep();
        $this->assertSame(0, $this->reserved($mug));
        $this->assertSame(0, $this->reserved($bag));
        $this->getJson(self::API)->assertOk()->assertJsonPath('count', 0)->assertJsonPath('removed.0.reason', 'reservation')
            ->assertJsonCount(2, 'removed');
        $this->postJson(self::API.'/restore')->assertOk()->assertJsonPath('count', 3)->assertJsonPath('reservation', null);
    }

    public function test_two_buyers_cannot_reserve_the_last_piece(): void
    {
        $mug = $this->product('mug', 1);
        $first = $this->signIn();
        $this->add($mug)->assertOk();
        $second = $this->signIn();
        $this->add($mug)->assertOk();
        $this->signIn($first);
        $this->postJson(self::API.'/reserve')->assertOk();
        $this->signIn($second);
        $this->postJson(self::API.'/reserve')->assertStatus(409)->assertJsonPath('refused', 'blocked')
            ->assertJsonPath('lines.0.problem', 'sold_out');
        $this->assertSame(1, $this->reserved($mug));
        // The holder still sees the piece as theirs.
        $this->signIn($first);
        $this->getJson(self::API)->assertJsonPath('lines.0.problem', null)->assertJsonPath('lines.0.max', 1);
    }

    public function test_confirmed_designs_move_to_my_designs_and_the_rest_stay_a_draft(): void
    {
        $category = Category::create(['name' => 'Shirt', 'slug' => 'shirt', 'is_active' => true]);
        $model = ProductModel::create(['category_id' => $category->id, 'name' => 'Shirt', 'slug' => 'tee']);
        $model->forceFill(['raw_status' => 'published', 'raw_version' => 1, 'price_ready' => true, 'price_revision' => 1,
            'raw_settings' => ['area_details' => [['fee_toman' => 0]]]])->save();
        DB::table('catalog_price_versions')->insert(['model_id' => $model->id, 'revision' => 1, 'editor' => 'test',
            'created_at' => now(), 'rates' => json_encode(['production' => [['from' => 1, 'amount' => 120000]], 'design' => [],
                'platform' => [['from' => 1, 'amount' => 0]], 'packaging' => [['from' => 1, 'amount' => 0]], 'rate' => 0,
                'factor' => 100, 'include_print' => false, 'additions' => []])]);
        $variant = fn (string $sku) => DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => $sku,
            'price_toman' => 120000, 'stock' => 3, 'selection_enabled' => true]);
        [$black, $white] = [$variant('black'), $variant('white')];
        DB::table('catalog_model_print_areas')->insert(['product_model_id' => $model->id, 'position' => 0,
            'name' => 'Front', 'width_mm' => 100, 'height_mm' => 100, 'pixel_width' => 600, 'pixel_height' => 600, 'safe_margin_mm' => 0]);
        $this->signIn();

        $draft = $this->postJson('/api/v1/editor-projects', ['name' => 'طرح'])->assertOk()->json('id');
        $url = "/api/v1/editor-projects/$draft";
        $picture = UploadedFile::fake()->image('p.png', 600, 600);
        $bytes = file_get_contents($picture->getRealPath());
        $hash = hash('sha256', $bytes);
        $this->call('PUT', "$url/assets/$hash", [], [], [], ['CONTENT_TYPE' => 'application/octet-stream'], $bytes)->assertNoContent();
        $layer = ['id' => (string) Str::uuid(), 'asset' => $hash, 'name' => 'photo', 'kind' => 'image',
            'x' => .5, 'y' => .5, 'width' => .5, 'height' => .5, 'angle' => 0];
        $snapshot = ['current' => 0, 'area' => 0, 'files' => [], 'items' => [
            ['slug' => 'tee', 'variant' => $black, 'pages' => [[$layer]]],
            ['slug' => 'tee', 'variant' => $white, 'pages' => [[$layer]]],
        ]];
        $this->putJson($url, ['revision' => 0, 'snapshot' => $snapshot])->assertOk();
        $this->postJson("$url/print", ['revision' => 1, 'item' => 0])->assertOk();
        $snapshot['items'][0]['approved'] = true;
        $this->putJson($url, ['revision' => 1, 'snapshot' => $snapshot])->assertOk();

        $body = ['project' => $draft, 'revision' => 2, 'consent' => true, 'items' => [['index' => 1, 'expected' => 120000]]];
        $this->postJson(self::API.'/designs', $body)->assertStatus(422)->assertJsonPath('code', 'approval');
        $body['items'][0]['index'] = 0;
        $added = $this->postJson(self::API.'/designs', ['consent' => false] + $body)->assertStatus(422);
        $added = $this->postJson(self::API.'/designs', $body)->assertOk()->assertJsonPath('count', 1)
            ->assertJsonPath('draft', $draft)->assertJsonPath('lines.0.kind', 'design')->assertJsonPath('lines.0.unit', 120000);
        $line = $added->json('added.0');
        $kept = $added->json('lines.0.project_id');

        $this->getJson('/api/v1/editor-projects')->assertJsonCount(1)->assertJsonCount(1, '0.snapshot.items');
        $this->getJson('/api/v1/editor-projects?kept=1')->assertJsonCount(1)->assertJsonPath('0.id', $kept);
        $this->get(self::API."/$line/preview/0")->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->deleteJson("/api/v1/editor-projects/$kept", ['revision' => 1])->assertStatus(409);

        // "Edit design" changes only this line.
        $edited = $this->getJson("/api/v1/editor-projects/$kept")->json('snapshot');
        // The browser sends only what the editor owns.
        unset($edited['items'][0]['name'], $edited['items'][0]['areas'], $edited['items'][0]['version']);
        unset($edited['items'][0]['pages'][0][0]['pixelWidth'], $edited['items'][0]['pages'][0][0]['pixelHeight']);
        $edited['items'][0]['variant'] = $white;
        $this->putJson("/api/v1/editor-projects/$kept", ['revision' => 1, 'snapshot' => $edited])->assertOk();
        $this->getJson(self::API)->assertJsonPath('lines.0.variant_id', $black);
        $this->postJson("/api/v1/editor-projects/$kept/print", ['revision' => 2, 'item' => 0])->assertOk();
        $edited['items'][0]['approved'] = true;
        $this->putJson("/api/v1/editor-projects/$kept", ['revision' => 2, 'snapshot' => $edited])->assertOk();
        $this->putJson(self::API."/$line/design", ['revision' => 3, 'expected' => 120000, 'consent' => true])->assertOk()
            ->assertJsonPath('lines.0.variant_id', $white)->assertJsonPath('lines.0.quantity', 1);

        // The cart deadline never removes the design.
        $this->at('12:40');
        $this->getJson(self::API)->assertJsonPath('count', 0);
        $this->putJson(self::API."/$line/design", ['revision' => 3, 'expected' => 120000, 'consent' => true])->assertStatus(410);
        $this->travel(30)->days();
        \Modules\Catalog\Services\EditorProjects::expire();
        $this->assertNotNull(DB::table('editor_projects')->find($kept));
    }
}
