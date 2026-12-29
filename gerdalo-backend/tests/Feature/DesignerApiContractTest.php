<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Modules\Catalog\Models\Design;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Models\Product;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Tests\Support\CreatesPanelAccounts;
use Tests\TestCase;

final class DesignerApiContractTest extends TestCase
{
    use CreatesPanelAccounts, RefreshDatabase;

    private const PREFIX = 'api/{lang}/v1/designer/';
    private const URL = '/api/fa/v1/designer/';
    private const PAGE = [
        'current_page', 'data', 'first_page_url', 'from', 'last_page', 'last_page_url',
        'links' => ['*' => ['url', 'label', 'active']],
        'next_page_url', 'path', 'per_page', 'prev_page_url', 'to', 'total',
    ];

    public function test_route_methods_names_middleware_and_access_gate(): void
    {
        $expected = [
            'POST auth/login' => 'throttle:12,1,designer-login',
            'GET|HEAD dashboard' => null,
            'GET|HEAD sales' => null,
            'GET|HEAD templates/{model}/{index}' => null,
            'GET|HEAD designs' => null,
            'POST designs' => 'throttle:10,1,designer-upload',
            'GET|HEAD designs/{design}' => null,
            'POST designs/{design}/versions' => 'throttle:10,1,designer-upload',
            'POST designs/{design}/versions/{version}/submit' => null,
            'GET|HEAD designs/{design}/versions/{version}/download' => null,
            'GET|HEAD designs/{design}/versions/{version}/preview' => null,
            'GET|HEAD product-models' => null,
            'GET|HEAD product-attributes' => null,
            'GET|HEAD product-types' => null,
            'GET|HEAD products' => null,
            'POST products' => null,
            'GET|HEAD products/{product}' => null,
            'PUT products/{product}' => null,
            'DELETE products/{product}' => null,
            'POST products/{product}/submit' => null,
            'PUT products/{product}/taxonomies' => 'throttle:30,1,studio-taxonomy',
            'GET|HEAD profile' => null,
            'PUT profile' => null,
            'GET|HEAD terms' => null,
            'POST terms' => 'permission:designer.terms.accept',
            'GET|HEAD works' => null,
            'GET|HEAD works/options' => null,
            'GET|HEAD works/preview/{id}' => null,
            'GET|HEAD works/{id}' => null,
            'POST works' => null,
            'PUT works/{id}' => null,
            'POST works/{id}/{action}' => null,
            'POST works/import/{project}' => 'throttle:10,1,studio-import',
        ];
        $expected['GET|HEAD collection-limit'] = null;
        $expected['POST collections/{id}/{action}'] = 'throttle:30,1,studio-taxonomy';
        foreach ([
            'PUT custom-work',
            'GET|HEAD jobs',
            'GET|HEAD jobs/{job}',
            'POST jobs/{job}/accept',
            'POST jobs/{job}/reject',
            'POST jobs/{job}/versions',
            'POST jobs/{job}/questions',
            'GET|HEAD jobs/{job}/references/{reference}',
            'GET|HEAD jobs/{job}/versions/{version}/{name}',
        ] as $key) {
            $expected[$key] = 'throttle:120,1,studio-jobs';
        }
        foreach (['collections', 'tags'] as $resource) {
            $expected += [
                "GET|HEAD $resource" => null,
                "GET|HEAD $resource/products" => null,
                "GET|HEAD $resource/{id}" => null,
                "POST $resource" => 'throttle:30,1,studio-taxonomy',
                "PUT $resource/{id}" => 'throttle:30,1,studio-taxonomy',
                "DELETE $resource/{id}" => 'throttle:30,1,studio-taxonomy',
            ];
        }
        // Income and withdrawal, which a designer whose selling was stopped keeps (F-364).
        $money = [
            'GET|HEAD earnings' => null,
            'POST earnings/payouts' => 'throttle:20,1,payout',
            'DELETE earnings/payouts/{id}' => null,
            'POST earnings/bank/code' => 'throttle:10,1,bank-code',
            'POST earnings/bank' => 'throttle:10,1,bank-change',
            'GET|HEAD stop-request' => null,
            'POST stop-request' => 'throttle:5,1,stop-request',
        ];
        $expected += $money;

        $routes = collect(Route::getRoutes()->getRoutes())
            ->filter(fn ($route) => str_starts_with($route->uri(), self::PREFIX))
            ->keyBy(fn ($route) => implode('|', $route->methods()).' '.substr($route->uri(), strlen(self::PREFIX)));
        $this->assertEqualsCanonicalizing(array_keys($expected), $routes->keys()->all());
        $protected = [];
        foreach ($expected as $key => $extra) {
            [$methods, $path] = explode(' ', $key);
            $route = $routes[$key];
            $middleware = ['set-locale', 'api'];
            if (! str_starts_with($path, 'auth/')) {
                $middleware[] = 'auth:api';
                $middleware[] = array_key_exists($key, $money) ? \Modules\Users\Http\Middleware\EnsureEarningsAccess::class
                    : \Modules\Users\Http\Middleware\EnsureDesignerAccess::class;
                $url = str_replace(['{action}', '{project}'], ['submit', '00000000-0000-4000-8000-000000000001'], $path);
                $protected[] = [explode('|', $methods)[0], self::URL.preg_replace('/\{\w+\}/', '1', $url), array_key_exists($key, $money)];
            }
            if ($extra !== null) {
                $middleware[] = $extra;
            }
            $this->assertSame($middleware, $route->gatherMiddleware(), $key);
            $this->assertSame($key === 'POST terms' ? 'designer.terms.accept' : null, $route->getName(), $key);
        }
        foreach ($protected as [$method, $url]) {
            $this->json($method, $url)->assertUnauthorized()->assertJsonPath('code', 'UNAUTHENTICATED');
        }
        $this->actingAs($this->designer('denied', DesignerAccess::DISABLED), 'api');
        foreach ($protected as [$method, $url, $earnings]) {
            if (! $earnings) {
                $this->json($method, $url)->assertForbidden()->assertJsonPath('code', 'ERROR');
            }
        }
        $this->getJson(self::URL.'earnings')->assertOk()->assertJsonPath('access_stopped', true);
        $this->postJson(self::URL.'stop-request')->assertConflict();
    }

    public function test_catalog_options_and_owned_lists_preserve_response_shapes(): void
    {
        $this->configureProductType();
        $owner = $this->designer('owner');
        $other = $this->designer('other');
        $design = Design::create(['designer_id' => $owner->id, 'product_type' => 'mug']);
        Design::create(['designer_id' => $other->id, 'product_type' => 'mug']);
        $product = $this->product($owner);
        $this->product($other);
        $this->actingAs($owner, 'api');

        $this->getJson(self::URL.'product-types')->assertOk()->assertJsonPath('data.0.product_type', 'mug')
            ->assertJsonStructure(['data' => ['*' => [...DesignerProductType::FIELDS, 'product_type', 'version']]]);
        $this->getJson(self::URL.'product-models')->assertUnprocessable()
            ->assertJsonPath('code', 'VALIDATION_ERROR')->assertJsonValidationErrors('product_type');
        $this->getJson(self::URL.'designs?product_type=mug')->assertOk()->assertJsonStructure(self::PAGE)
            ->assertJsonPath('per_page', 20)->assertJsonPath('links.1.page', 1)
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $design->id);
        $this->getJson(self::URL.'products?status=draft')->assertOk()->assertJsonStructure(self::PAGE)
            ->assertJsonPath('per_page', 20)->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $product->id);
        $this->getJson(self::URL.'products?status=wrong')->assertUnprocessable()->assertJsonValidationErrors('status');
        $this->getJson(self::URL.'designs?product_type[]=wrong')->assertUnprocessable()->assertJsonValidationErrors('product_type');
        foreach (['collections', 'tags'] as $resource) {
            $this->getJson(self::URL.$resource)->assertOk()->assertJsonStructure(self::PAGE)->assertJsonPath('per_page', 25);
            // A collection only takes published products (F-448); a tag can be put on a draft too.
            $choices = $this->getJson(self::URL.$resource.'/products')->assertOk()->assertJsonStructure(self::PAGE)
                ->assertJsonPath('per_page', 25)->assertJsonPath('total', $resource === 'tags' ? 1 : 0);
            if ($resource === 'tags') $choices->assertJsonPath('data.0.id', $product->id);
        }
    }

    public function test_foreign_nested_ids_and_error_precedence(): void
    {
        $this->configureProductType();
        $owner = $this->designer('owner');
        $other = $this->designer('other');
        $ownDesign = Design::create(['designer_id' => $owner->id, 'product_type' => 'mug']);
        $foreign = Design::create(['designer_id' => $other->id, 'product_type' => 'mug']);
        $version = $foreign->versions()->create([
            'version' => 1, 'original_name' => 'art.png', 'mime_type' => 'image/png',
            'width' => 100, 'height' => 100, 'size_bytes' => 1, 'sha256' => str_repeat('a', 64),
            'original_path' => 'private.png', 'preview_path' => 'private.webp',
        ]);
        $product = $this->product($other);
        $this->actingAs($owner, 'api');

        $this->getJson(self::URL."designs/$foreign->id")->assertNotFound();
        $this->postJson(self::URL."designs/$foreign->id/versions")->assertNotFound();
        foreach (['preview', 'download'] as $operation) {
            $this->getJson(self::URL."designs/$ownDesign->id/versions/$version->id/$operation")->assertNotFound();
        }
        $this->putJson(self::URL."products/$product->id")->assertUnprocessable()->assertJsonValidationErrors('version');
        $this->putJson(self::URL."products/$product->id", [
            'version' => 1, 'translations' => ['fa' => ['name' => 'Foreign']],
            'model_ids' => [], 'share_toman' => null, 'design_version_id' => null,
        ])->assertNotFound();
        $this->putJson(self::URL."products/$product->id/taxonomies")->assertNotFound();
        foreach (['collections', 'tags'] as $resource) {
            $this->putJson(self::URL."$resource/999", ['payload' => '{'])->assertUnprocessable()->assertJsonValidationErrors('payload');
            $this->putJson(self::URL."$resource/999")->assertNotFound();
            $this->deleteJson(self::URL."$resource/999")->assertNotFound();
        }
    }

    public function test_terms_use_the_authenticated_designer_and_require_the_accept_permission(): void
    {
        $owner = $this->panelAccount();
        $other = $this->panelAccount(acceptedTerms: true);
        $path = self::URL.'terms';
        $this->actingAs($owner, 'api');

        $this->getJson($path.'?designer_id='.$other->id)->assertOk()
            ->assertJsonPath('data.accepted', false)->assertJsonPath('data.latest_acceptance', null);

        $owner->removeRole(User::TYPE_DESIGNER);
        $owner->givePermissionTo(DesignerAccess::PANEL);
        $payload = ['version' => 1, 'accepted' => true, 'designer_id' => $other->id];
        $this->postJson($path, $payload)->assertForbidden()->assertJsonPath('code', 'FORBIDDEN');
        $this->assertDatabaseMissing('designer_terms_acceptances', ['designer_id' => $owner->id]);

        $owner->givePermissionTo(DesignerAccess::TERMS);
        $this->postJson($path, $payload)->assertOk()
            ->assertJsonPath('data.latest_acceptance.designer_id', $owner->id);
        $this->assertDatabaseCount('designer_terms_acceptances', 2);
    }

    private function designer(string $name, string $status = DesignerAccess::APPROVED): User
    {
        return $this->panelAccount([
            'first_name' => $name, 'last_name' => 'Fixture', 'email' => "$name@example.test", 'password' => 'unused',
        ], $status);
    }

    private function product(User $designer): Product
    {
        return Product::create([
            'designer_id' => $designer->id, 'name' => 'Product', 'slug' => 'fixture-'.$designer->id,
            'review_status' => 'draft', 'status' => 'draft',
        ]);
    }

    private function configureProductType(): void
    {
        $type = new DesignerProductType([
            'min_width' => 80, 'min_height' => 80, 'max_pixels' => 50000, 'max_bytes' => 40000,
            'share_min_toman' => 2000, 'share_max_toman' => 10000,
        ]);
        $type->product_type = 'mug';
        $type->save();
    }
}
