<?php

namespace Tests\Feature;

use Illuminate\Routing\Events\RouteMatched;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Services\DesignFiles;
use Modules\Catalog\Services\SalesRanking;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Models\BlogCategory;

/**
 * Walks every route that needs no sign-in and looks for sales counts and designer income in what it
 * answers, by key and by value. A new public route fails here until it is walked or left out below.
 */
final class PublicRoutesSalesPrivacyTest extends StudioWorkFixture
{
    use \Tests\Support\CreatesPanelAccounts;

    private const SHARE = 7777;

    private const SOLD = 4321;

    private const PRIVATE_KEYS = '/^(sold(_.*)?|units|sales(_count|_total)?|.*_sales|share_toman|.*_share_toman|designer_share.*|.*income.*|earnings?|revenue|payouts?|commission|partners|(exact_)?ledger|exact|net|basis|pricing|base_price_toman)$/i';

    /** Routes that answer no catalog or designer data, with the reason. */
    private const LEFT_OUT = [
        'auth' => '#^(POST|GET) api/\{lang\}/v1/(auth|designer/auth)/#',
        'writes that echo the visitor' => '#^POST api/\{lang\}/v1/(contact|blog/comments)$#',
        'test bank and gateway return pages' => '#payments/(callback|test-gateway)#',
        'files, not data' => '#^(GET|PUT) (storage/|up$|api/v1/(site-media|review-images|studio-gallery/\{id\}|editor-assets|print-briefs|editor-projects/\{id\}/(assets|print/)|cart/\{line\}/preview))#',
        'asset upload of the visitor' => '#^PUT api/v1/editor-projects/\{id\}/assets/#',
        'robots text' => '#seo/robots\.txt$#',
    ];

    /** Routes a visitor in this world can only be refused by; their answer is still read. */
    private const REFUSALS = [
        'PUT api/v1/cart/checkout/code', 'POST api/v1/cart/merge', 'POST api/v1/cart/packs', 'POST api/v1/cart/designs',
        'PUT api/v1/cart/{line}/design', 'DELETE api/v1/cart/{line}/notice', 'POST api/v1/cart/restore',
        'POST api/v1/cart/{line}/restore', 'PUT api/v1/cart/{line}/urgent', 'POST api/v1/editor-projects/{id}/claim',
        'POST api/v1/editor-projects/{id}/copy', 'POST api/v1/editor-projects/{id}/print',
        'GET api/v1/raw-products/{slug}/guide/{id}', 'GET api/v1/editor/{slug}/model3d',
        'POST api/v1/cart/orders/{order}/cancel',
        'GET api/{lang}/v1/seo',
        'GET api/{lang}/v1/pages/slug/{slug}',
        'GET api/{lang}/v1/blog/authors/{slug}/blogs',
        'GET api/{lang}/v1/blog/authors/{slug}',
    ];

    private array $walked = [];

    private ?string $matched = null;

    public function test_no_public_route_tells_sales_or_designer_income(): void
    {
        Event::listen(RouteMatched::class, fn (RouteMatched $event) => $this->matched =
            $event->request->method().' '.$event->route->uri());
        [$product, $variant, $slugs] = $this->world();

        $this->browse($product, $slugs);
        $this->shop($product, $variant);
        $this->draw($slugs['raw']);

        $missing = [];
        foreach (Route::getRoutes() as $route) {
            if (collect($route->gatherMiddleware())->contains(fn ($name) => is_string($name)
                && (str_starts_with($name, 'auth') || str_contains($name, 'Authenticate')))) continue;
            foreach (array_diff($route->methods(), ['HEAD', 'OPTIONS']) as $method) {
                $key = "$method {$route->uri()}";
                $left = collect(self::LEFT_OUT)->contains(fn ($pattern) => preg_match($pattern, $key));
                if (!$left && !isset($this->walked[$key])) $missing[] = $key;
            }
        }
        $this->assertSame([], $missing, 'Public routes that were not walked');
    }

    /** A published designer with a share and many sales on every work, a collection and an article. */
    private function world(): array
    {
        $designer = 'sara-'.$this->owner->id;
        $this->owner->translations()->updateOrCreate(['locale' => 'fa'], ['entity_type' => 'designer', 'name' => 'Sara',
            'slug' => $designer, 'status' => 'published', 'published_at' => now()]);
        $this->owner->forceFill(['guide_consent' => true])->save();
        $this->submit(['tags' => ['کوهستان']] + $this->draft);
        $this->actingAs($this->admin, 'api');
        $this->postJson(self::ADMIN.'/1/decision', ['revision' => 2, 'decision' => 'approve'])->assertOk();

        $links = DB::table('studio_work_products')->orderBy('product_id')->get();
        DB::table('products')->whereIn('id', $links->pluck('product_id'))->update(['designer_share_toman' => self::SHARE]);
        $order = DB::table('orders')->insertGetId($this->row('orders', ['user_id' => $this->owner->id,
            'status' => 'delivered', 'paid_at' => now()->subDay()]));
        foreach ($links as $link) {
            DB::table('order_lines')->insert($this->row('order_lines', ['order_id' => $order, 'quantity' => self::SOLD,
                'product_id' => $link->product_id, 'source_variant_id' => DB::table('catalog_variants')
                    ->where('product_model_id', DB::table('products')->where('id', $link->product_id)->value('product_model_id'))
                    ->value('source_variant_id')]));
        }
        app(SalesRanking::class)->refresh();
        $this->assertNotEmpty(SalesRanking::units('designer'));

        $product = (int) $links[0]->product_id;
        foreach (['admin' => null, 'own' => $this->owner->id] as $slug => $owner) {
            $entry = CatalogTaxonomy::forType('collection')->newQuery()->create(['designer_id' => $owner, 'published_at' => now()]);
            $entry->translations()->create(['locale' => 'fa', 'name' => $slug, 'slug' => "$slug-set", 'status' => 'published']);
            DB::table('catalog_collection_product')->insert($this->row('catalog_collection_product',
                ['collection_id' => $entry->id, 'product_id' => $product]));
        }
        $tag = CatalogTaxonomy::forType('tag')->newQuery()->create(['designer_id' => $this->owner->id]);
        $tag->translations()->create(['locale' => 'fa', 'name' => 'hills', 'slug' => 'hills', 'status' => 'published']);
        DB::table('catalog_tag_product')->insert($this->row('catalog_tag_product', ['tag_id' => $tag->id, 'product_id' => $product]));
        $category = BlogCategory::create(['name' => 'Journal', 'slug' => 'journal']);
        $post = Blog::create(['title' => 'Post', 'slug' => 'post', 'locale' => 'fa', 'published_at' => now()->subDay(),
            'blog_category_id' => $category->id]);
        DB::table('blog_products')->insert($this->row('blog_products', ['blog_id' => $post->id, 'product_id' => $product]));
        \Modules\Catalog\Models\Category::where('slug', 'mugs')->firstOrFail()->translations()->updateOrCreate(['locale' => 'fa'],
            ['entity_type' => 'category', 'name' => 'Mugs', 'slug' => 'mugs', 'status' => 'published', 'published_at' => now()->subDay()]);
        Cache::flush();
        auth('api')->forgetUser();
        $this->app['auth']->forgetGuards();

        $slug = fn (string $type) => $this->getJson("/api/v1/catalog-listing?type=$type")->assertOk()->json('data.0.slug');
        $slugs = ['ready' => $slug('ready'), 'design' => $slug('design'), 'raw' => $slug('raw'), 'designer' => $designer];
        $variant = (int) $this->getJson('/api/v1/products/'.$slugs['ready'])->json('variant_id');
        $product = (int) $this->getJson('/api/v1/products/'.$slugs['ready'])->json('id');

        return [$product, $variant, $slugs];
    }

    private function browse(int $product, array $slugs): void
    {
        ['ready' => $ready, 'design' => $design, 'raw' => $raw, 'designer' => $designer] = $slugs;
        $source = DB::table('catalog_variants')->whereNull('source_variant_id')->first();
        foreach ([
            'search-suggestions?q=Art', 'catalog-listing', 'catalog-listing?sort=bestseller', 'catalog-listing?hub=1', 'catalog-listing?q=Art',
            'catalog-listing?type=design&sort=bestseller', 'catalog-listing?type=design&q=Art', 'catalog-listing?type=raw&sort=bestseller',
            'products', 'products?sort=bestseller', 'products?q=Art', 'products?discounted=1', "products/$ready",
            "products/$product/details", "products/$product/rows", "products/$product/localized-slug?locale=fa",
            'catalog-filters?section=products', 'categories', 'categories/mugs', 'languages', "design-pages/$design", "editor/$raw/designs",
            'editor', "editor/$raw", "editor/$raw/model3d", "raw-products/$raw", "raw-products/$raw/page", "raw-products/$raw/guide/1",
            "design-packs?variant_id=$source->id", 'designers', 'designers?sort=popular', 'designers?q=Sara', 'designers-sitemap',
            "designers/$designer", "designers/$designer/works?tab=products&sort=bestseller",
            "designers/$designer/works?tab=designs&sort=bestseller", 'designers/'.$designer.'/collections/own-set',
            'designers/'.$designer.'/tags/hills', 'collections', 'collections/admin-set', 'collections/admin-set?sort=bestseller',
            'designers/'.$designer.'/collections/own-set?sort=bestseller', 'catalog-sitemap/collections',
            "catalog-reviews/ready/$product", "catalog-questions/ready/$product", 'home', 'home-designs', 'seller-guide',
            'site-content/home', 'site-content/product', 'site-content/designers', 'studio-gallery',
        ] as $path) {
            $this->walk('GET', "/api/v1/$path");
        }
        foreach (['blog', 'blog/slug/post', 'blog/post', 'blog/categories', 'blog/tags', 'blog/authors/nobody',
            'blog/authors/nobody/blogs', 'blog/1/comments', 'blog/1/faqs', 'pages/slug/about', 'seo?page=home', 'seo/redirects',
            'seo/settings', 'users/profile/'.$this->owner->id, 'users/avatar/'.$this->owner->id] as $path) {
            $this->walk('GET', "/api/fa/v1/$path");
        }
    }

    private function shop(int $product, int $variant): void
    {
        $price = (int) $this->getJson('/api/v1/products/'.$this->getJson('/api/v1/catalog-listing')->json('data.0.slug'))->json('final_price');
        $guest = ['X-Cart-Key' => str_repeat('c', 64)];
        $item = ['product_id' => $product, 'variant_id' => $variant, 'expected' => $price];
        $this->walk('POST', '/api/v1/catalog/quote', ['items' => [['product_id' => $product, 'variant_id' => $variant, 'quantity' => 2]]]);
        $this->walk('POST', '/api/v1/collection-views', ['id' => DB::table('catalog_collections')->value('id')]);
        $line = $this->walk('POST', '/api/v1/cart', $item, $guest)->json('line');
        $this->walk('GET', '/api/v1/cart', headers: $guest);
        $this->walk('PUT', "/api/v1/cart/$line", ['quantity' => 2], $guest);
        $this->walk('PUT', "/api/v1/cart/$line/urgent", ['urgent' => false], $guest);
        $this->walk('PUT', "/api/v1/cart/$line/design", ['revision' => 0, 'expected' => $price, 'consent' => true], $guest);
        $this->walk('DELETE', "/api/v1/cart/$line/notice", headers: $guest);
        $this->walk('DELETE', "/api/v1/cart/$line", headers: $guest);
        $this->walk('POST', "/api/v1/cart/$line/restore", headers: $guest);
        $this->walk('POST', '/api/v1/cart/restore', headers: $guest);
        $this->walk('DELETE', '/api/v1/cart', headers: $guest);
        $this->walk('POST', '/api/v1/cart/packs', ['variant_id' => $variant, 'pack_id' => 1, 'urgent' => false, 'quantity' => 1,
            'expected' => $price, 'expected_pack' => 0], $guest);

        $buyer = $this->panelAccount(['type' => 'customer'], null);
        $buyer->forceFill(['national_id' => '0012345679', 'birth_date' => '1990-01-01', 'gender' => 'female',
            'phone' => '09121234567'])->save();
        $this->actingAs($buyer, 'api');
        $buyer->marketplaceAddresses()->create(['province_id' => 1, 'city_id' => 1, 'is_default' => true,
            'details' => ['address_line' => 'خیابان آزمایشی ۱۲', 'recipient_is_other' => false]]);
        $method = DB::table('shipping_methods')->insertGetId(['kind' => 'post', 'name_fa' => 'پست', 'name_en' => 'Post',
            'cost' => 500, 'days_min' => 1, 'days_max' => 3]);
        $this->walk('POST', '/api/v1/cart/merge', [], $guest);
        $this->walk('POST', '/api/v1/cart/designs', ['project' => '00000000-0000-4000-8000-000000000000', 'revision' => 0,
            'consent' => true, 'items' => [['index' => 0, 'expected' => $price]]]);
        $this->walk('POST', '/api/v1/cart', $item);
        $this->walk('POST', '/api/v1/cart/reserve');
        $this->walk('GET', '/api/v1/cart/shipping');
        $this->walk('PUT', '/api/v1/cart/shipping', ['method_id' => $method]);
        $this->walk('POST', '/api/v1/cart/shipping/confirm');
        $quote = $this->walk('GET', '/api/v1/cart/checkout')->json('quote');
        $this->walk('PUT', '/api/v1/cart/checkout/code', ['code' => 'NOPE']);
        $this->walk('DELETE', '/api/v1/cart/checkout/code');
        $this->walk('POST', '/api/v1/cart/checkout/pay', ['quote' => $this->getJson('/api/v1/cart/checkout')->json('quote') ?? $quote]);
        $order = (int) DB::table('orders')->where('user_id', $buyer->id)->max('id');
        $this->walk('GET', "/api/v1/cart/orders/$order");

        // The same unpaid order, opened through the payment link of a manual order.
        DB::table('orders')->where('id', $order)->update(['manual' => true, 'pay_token' => 'linktoken']);
        $this->walk('GET', '/api/v1/pay/linktoken');
        $this->walk('POST', '/api/v1/pay/linktoken');
        $this->walk('POST', "/api/v1/cart/orders/$order/cancel");
        $this->app['auth']->forgetGuards();
    }

    private function draw(string $raw): void
    {
        $headers = ['X-Editor-Key' => str_repeat('a', 64)];
        $url = '/api/v1/editor-projects';
        $id = $this->walk('POST', $url, ['name' => 'Mine'], $headers)->json('id');
        $variant = DB::table('catalog_variants')->whereNull('source_variant_id')
            ->where('product_model_id', DB::table('product_models')->where('slug', $raw)->value('id'))->value('id')
            ?? DB::table('catalog_variants')->whereNull('source_variant_id')->value('id');
        $snapshot = ['current' => 0, 'area' => 0, 'files' => [], 'items' => [['slug' => $raw, 'variant' => $variant, 'pages' => [[]]]]];
        $this->walk('PUT', "$url/$id", ['revision' => 0, 'snapshot' => $snapshot], $headers);
        $this->walk('GET', "$url/$id", headers: $headers);
        $this->walk('GET', "$url/$id/model/$raw", headers: $headers);
        $this->walk('PATCH', "$url/$id", ['revision' => 1, 'name' => 'Renamed'], $headers);
        $this->walk('POST', "$url/$id/print", ['revision' => 2], $headers);
        $buyer = $this->panelAccount(['type' => 'customer'], null);
        $this->actingAs($buyer, 'api');
        $this->walk('POST', "$url/$id/claim", headers: $headers);
        $this->walk('GET', $url);
        $this->walk('POST', "$url/$id/copy", ['revision' => 2], $headers);
        $this->walk('DELETE', "$url/$id", ['revision' => (int) DB::table('editor_projects')->where('id', $id)->value('revision')], $headers);
    }

    private function walk(string $method, string $url, array $data = [], array $headers = [], bool $refusable = false): TestResponse
    {
        $this->matched = null;
        $response = $this->json($method, $url, $data, $headers);
        $label = "$method $url → {$response->getStatusCode()}";
        $this->assertNotNull($this->matched, "No route answered $label");
        $this->assertLessThan(500, $response->getStatusCode(), "$label ".$response->getContent());
        if (!$refusable && !in_array($this->matched, self::REFUSALS, true)) {
            $this->assertLessThan(400, $response->getStatusCode(), "$label ".$response->getContent());
        }
        $this->walked[$this->matched] = true;
        $body = json_decode((string) $response->baseResponse->getContent(), true);
        if (is_array($body)) $this->inspect($body, $label);

        return $response;
    }

    private function inspect(array $value, string $label): void
    {
        foreach ($value as $key => $child) {
            $this->assertDoesNotMatchRegularExpression(self::PRIVATE_KEYS, (string) $key, "$label: key $key");
            if (is_array($child)) {
                $this->inspect($child, $label);
            } elseif (is_numeric($child)) {
                $this->assertNotContains((float) $child, [(float) self::SHARE, (float) self::SOLD, (float) self::SOLD * 2],
                    "$label: $key holds a private number");
            }
        }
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
