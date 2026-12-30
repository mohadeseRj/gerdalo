<?php

namespace Modules\Catalog\Providers;

use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Facades\Route;
use Modules\Catalog\Http\Controllers\CatalogDesignController;
use Modules\Catalog\Http\Controllers\CatalogFilterController;
use Modules\Catalog\Http\Controllers\CategoryFilterController;
use Modules\Catalog\Http\Controllers\ProductIndexController;
use Modules\Catalog\Http\Controllers\PriceTableController;
use Modules\Catalog\Http\Controllers\PriceQuoteController;
use Modules\Catalog\Http\Controllers\RawCatalogController;
use Modules\Catalog\Http\Controllers\ReadyCatalogController;
use Modules\Catalog\Http\Controllers\PublicTaxonomyController;
use Modules\Catalog\Http\Controllers\ManageTaxonomyController;
use Modules\Catalog\Http\Controllers\TranslationPublicationController;
use Modules\Catalog\Services\AdminTranslationService;

class CatalogServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->scoped(\Modules\Catalog\Services\PriceTables::class);
        $this->app->singleton(\Modules\Catalog\Services\Payment\Gateways::class);
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/../Databases/Migrations');
        $admin = ['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin'];
        Route::middleware(['api', 'throttle:240,1,cart'])->prefix('api/v1/cart')
            ->controller(\Modules\Catalog\Http\Controllers\CartController::class)->group(function () {
                Route::get('/', 'show');
                Route::post('/', 'add');
                Route::delete('/', 'remove');
                Route::post('merge', 'merge');
                Route::post('reserve', 'reserve');
                Route::post('restore', 'restore');
                Route::post('designs', 'addDesigns');
                Route::post('packs', 'addPack');
                Route::put('{line}/urgent', 'urgent')->whereUuid('line');
                Route::get('shipping', 'shipping');
                Route::put('shipping', 'selectShipping');
                Route::post('shipping/confirm', 'confirmShipping');
                Route::get('checkout', 'checkout');
                // Kept tight so codes cannot be guessed one after another.
                Route::put('checkout/code', 'applyCode')->middleware('throttle:20,1,discount-code');
                Route::delete('checkout/code', 'removeCode');
                Route::put('{line}', 'quantity')->whereUuid('line');
                Route::delete('{line}', 'remove')->whereUuid('line');
                Route::post('{line}/restore', 'restore')->whereUuid('line');
                Route::delete('{line}/notice', 'dismiss')->whereUuid('line');
                Route::put('{line}/design', 'updateDesign')->whereUuid('line');
                Route::get('{line}/preview/{page}', 'preview')->whereUuid('line')->whereNumber('page');
            });
        $payments = \Modules\Catalog\Http\Controllers\PaymentController::class;
        Route::middleware(['api', 'throttle:240,1,cart'])->prefix('api/v1/cart')->controller($payments)->group(function () {
            Route::post('checkout/pay', 'pay')->middleware('throttle:30,1,pay');
            Route::get('orders/{order}', 'show')->whereNumber('order');
            Route::post('orders/{order}/cancel', 'cancel')->whereNumber('order');
        });
        Route::middleware(['api', 'throttle:120,1,payment-return'])->prefix('api/v1/payments')->controller($payments)->group(function () {
            Route::match(['get', 'post'], 'callback', 'callback');
            // Development only; the controller answers 404 anywhere else.
            Route::get('test-gateway/{token}', 'testPage')->whereAlphaNumeric('token');
            Route::post('test-gateway/{token}', 'testAnswer')->whereAlphaNumeric('token');
        });
        $orders = \Modules\Catalog\Http\Controllers\OrderPanelController::class;
        Route::middleware($admin)->prefix('api/v1/admin/orders')->controller($orders)->group(function () {
            Route::middleware('permission:panel.orders.view')->group(function () {
                Route::get('', 'index');
                Route::get('{order}', 'show')->whereNumber('order');
                Route::get('{order}/lines/{line}/{page}/{kind}', 'picture')->whereNumber(['order', 'line', 'page'])->whereIn('kind', ['preview', 'file']);
                Route::get('printers', 'printers');
            });
            Route::middleware('permission:panel.orders.update')->group(function () {
                // Approving and refusing a design also asks for the approve permission, inside.
                Route::post('{order}/actions', 'act')->whereNumber('order');
                Route::post('bulk', 'bulk');
                Route::post('tracking', 'tracking');
                Route::post('{order}/notes', 'note')->whereNumber('order');
                Route::post('{order}/follow-up', 'followUp')->whereNumber('order');
                Route::put('{order}/printer', 'assignPrinter')->whereNumber('order');
                Route::put('{order}/address', 'address')->whereNumber('order');
                Route::put('{order}/courier', 'courier')->whereNumber('order');
                Route::post('{order}/brief', 'buildBrief')->whereNumber('order');
                Route::post('{order}/cancel', 'cancel')->whereNumber('order')->middleware('permission:panel.orders.approve');
                Route::post('printers', 'savePrinter');
                Route::put('printers/{id}', 'savePrinter')->whereNumber('id');
            });
            Route::middleware('permission:panel.orders.export')->group(function () {
                Route::get('{order}/brief', 'brief')->whereNumber('order');
                Route::post('{order}/brief/link', 'briefLink')->whereNumber('order');
            });
        });
        // Manual orders of the team (F-380).
        Route::middleware([...$admin, 'permission:panel.orders.create'])->prefix('api/v1/admin/orders/manual')
            ->controller(\Modules\Catalog\Http\Controllers\ManualOrderController::class)->group(function () {
                Route::get('options', 'options');
                Route::get('customers', 'customers');
                Route::get('customers/{id}', 'customer')->whereNumber('id');
                Route::get('products', 'products');
                Route::get('packs', 'packs');
                Route::post('review', 'review');
                Route::post('', 'store');
            });
        Route::middleware($admin)->prefix('api/v1/admin/sales-stop')
            ->controller(\Modules\Catalog\Http\Controllers\SalesStopController::class)->group(function () {
                Route::get('', 'show');
                Route::put('', 'stop');
                Route::delete('', 'resume');
            });
        // The payment link of a manual order; only its long random token opens it (D-13).
        Route::middleware(['api', 'throttle:60,1,pay-link'])->prefix('api/v1/pay')->controller($payments)->group(function () {
            Route::get('{token}', 'link')->whereAlphaNumeric('token');
            Route::post('{token}', 'payLink')->whereAlphaNumeric('token');
        });
        // The seven day link for a print shop; only the signature opens it.
        Route::middleware(['api', 'signed:relative', 'throttle:60,1,brief'])->get('api/v1/print-briefs/{order}', [$orders, 'sharedBrief'])
            ->whereNumber('order')->name('orders.brief');
        Route::middleware(['set-locale', 'api', 'auth:api', 'ensure-user-active', 'check-user-type:customer,designer', 'throttle:120,1,order-views'])
            ->prefix('api/{lang}/v1/account')->controller(\Modules\Catalog\Http\Controllers\OrderBuyerController::class)->group(function () {
                Route::get('payments', 'payments');
                Route::get('design-requests', 'designRequests');
                Route::get('private-products', 'privateProducts');
                Route::get('saved-designs', [\Modules\Catalog\Http\Controllers\AccountDesignsController::class, 'index']);
                Route::get('waiting', \Modules\Catalog\Http\Controllers\AccountWaitingController::class);
                Route::get('orders/{order}', 'show')->whereNumber('order');
                Route::get('orders/{order}/lines/{line}/preview/{page}', 'preview')->whereNumber(['order', 'line', 'page']);
            });
        Route::middleware(['set-locale', 'api', 'auth:api', 'ensure-user-active', 'check-user-type:customer,designer', 'throttle:30,1,order-actions'])
            ->prefix('api/{lang}/v1/account/orders/{order}')->controller(\Modules\Catalog\Http\Controllers\OrderBuyerController::class)->group(function () {
                Route::post('cancel', 'cancel')->whereNumber('order');
                Route::post('delivery', 'delivery')->whereNumber('order');
                Route::post('revision', 'revision')->whereNumber('order');
                Route::post('reorder', 'reorder')->whereNumber('order');
                Route::post('design-contact', 'designContact')->whereNumber('order');
            });
        Route::middleware(['set-locale', 'api', 'auth:api', 'ensure-user-active', 'check-user-type:customer,designer', 'throttle:30,1,order-actions'])
            ->post('api/{lang}/v1/account/private-products/{job}/cart', [\Modules\Catalog\Http\Controllers\OrderBuyerController::class, 'orderPrivate'])
            ->whereNumber('job');
        Route::middleware(['set-locale', 'api', 'auth:api', 'ensure-user-active', 'check-user-type:customer,designer', 'throttle:30,1,order-actions'])
            ->prefix('api/{lang}/v1/account')->controller(\Modules\Catalog\Http\Controllers\AccountDesignsController::class)->group(function () {
                Route::post('saved-designs/{project}/cart', 'order')->whereUuid('project');
                Route::patch('private-products/{job}', 'rename')->whereNumber('job');
            });
        // Custom design jobs, stage by stage (F-387).
        Route::middleware($admin)->prefix('api/v1/admin/design-orders')
            ->controller(\Modules\Catalog\Http\Controllers\DesignJobPanelController::class)->group(function () {
                Route::middleware('permission:panel.custom_orders.view')->group(function () {
                    Route::get('', 'index');
                    Route::get('{order}', 'show')->whereNumber('order');
                    Route::get('{order}/jobs/{job}/references/{reference}', 'reference')->whereNumber(['order', 'job', 'reference']);
                    Route::get('{order}/jobs/{job}/versions/{version}/{name}', 'versionFile')->whereNumber(['order', 'job', 'version']);
                });
                Route::middleware('permission:panel.custom_orders.update')->group(function () {
                    Route::put('{order}/contact', 'contact')->whereNumber('order');
                    Route::prefix('{order}/jobs/{job}')->whereNumber(['order', 'job'])->group(function () {
                        Route::put('', 'brief');
                        Route::post('assign', 'assign');
                        Route::post('changes', 'changes');
                        Route::post('references', 'addReference');
                        Route::delete('references/{reference}', 'removeReference')->whereNumber('reference');
                        Route::put('questions/{question}', 'reply')->whereNumber('question');
                    });
                });
                Route::middleware('permission:panel.custom_orders.approve')->prefix('{order}/jobs/{job}')->whereNumber(['order', 'job'])->group(function () {
                    Route::post('approvals', 'approvals');
                    Route::post('drop', 'drop');
                    Route::post('restore', 'restore');
                });
            });
        Route::middleware(['set-locale', 'api', 'auth:api', \Modules\Users\Http\Middleware\EnsureDesignerAccess::class, 'throttle:120,1,studio-jobs'])
            ->prefix('api/{lang}/v1/designer')->controller(\Modules\Catalog\Http\Controllers\DesignerJobController::class)->group(function () {
                Route::put('custom-work', 'availability');
                Route::get('jobs', 'index');
                Route::prefix('jobs/{job}')->whereNumber('job')->group(function () {
                    Route::get('', 'show');
                    Route::post('accept', 'accept');
                    Route::post('reject', 'reject');
                    Route::post('versions', 'submit');
                    Route::post('questions', 'ask');
                    Route::get('references/{reference}', 'reference')->whereNumber('reference');
                    Route::get('versions/{version}/{name}', 'versionFile')->whereNumber('version');
                });
            });
        Route::middleware([...$admin, 'permission:panel.orders.view', 'permission:panel.payments.approve'])
            ->post('api/v1/admin/orders/{order}/refund', [$orders, 'refund'])->whereNumber('order');
        Route::middleware($admin)->prefix('api/v1/admin/payments')
            ->controller(\Modules\Catalog\Http\Controllers\PaymentPanelController::class)->group(function () {
                Route::get('', 'index')->middleware('permission:panel.payments.view');
                Route::post('{attempt}/inquire', 'inquire')->whereNumber('attempt')->middleware('permission:panel.payments.update');
                Route::post('orders/{order}/refund', 'refund')->whereNumber('order')->middleware('permission:panel.payments.approve');
                Route::get('gateways', 'gateways')->middleware('permission:settings.view');
                Route::put('gateways', 'saveGateways')->middleware(['permission:settings.view', 'permission:settings.update']);
            });
        $reports = \Modules\Catalog\Http\Controllers\ReportPanelController::class;
        Route::middleware([...$admin, 'permission:dashboard.view'])->get('api/v1/admin/dashboard', [$reports, 'dashboard']);
        // The controller also keeps the money report to finance and the general manager (F-424).
        Route::middleware([...$admin, 'permission:panel.reports.view'])->prefix('api/v1/admin/reports')->controller($reports)->group(function () {
            Route::get('', 'kinds');
            Route::get('{kind}', 'show')->whereIn('kind', ['sales', 'finance', 'designers', 'operations']);
            Route::get('{kind}/export', 'export')->whereIn('kind', ['sales', 'finance', 'designers', 'operations'])
                ->middleware('permission:panel.reports.export');
        });
        Route::middleware([...$admin, 'permission:settings.view'])->prefix('api/v1/admin/language-settings')
            ->controller(\Modules\Catalog\Http\Controllers\LanguageSettingsController::class)->group(function () {
                Route::get('', 'show');
                Route::put('', 'save')->middleware('permission:settings.update');
            });
        Route::middleware([...$admin, 'permission:settings.view'])->prefix('api/v1/admin/shipping-methods')
            ->controller(\Modules\Catalog\Http\Controllers\ShippingMethodController::class)->group(function () {
                Route::get('', 'index');
                Route::post('', 'save')->middleware('permission:settings.update');
                Route::put('{id}', 'save')->whereNumber('id')->middleware('permission:settings.update');
            });
        $packs = \Modules\Catalog\Http\Controllers\DesignPackController::class;
        Route::middleware(['api', 'throttle:180,1,design-packs'])->get('api/v1/design-packs', [$packs, 'offers']);
        Route::middleware([...$admin, 'permission:catalog.products.update'])->prefix('api/v1/admin/design-packs')
            ->controller($packs)->group(function () {
                Route::get('', 'index');
                Route::post('', 'save');
                Route::put('rush', 'rush');
                Route::put('{id}', 'save')->whereNumber('id');
            });
        Route::middleware([...$admin, 'permission:catalog.products.update'])->prefix('api/v1/admin/discount-codes')
            ->controller(\Modules\Catalog\Http\Controllers\DiscountCodeController::class)->group(function () {
                Route::get('', 'index');
                Route::post('', 'save');
                Route::put('{id}', 'save')->whereNumber('id');
                Route::delete('{id}', 'destroy')->whereNumber('id');
            });
        Route::middleware($admin)->prefix('api/v1/admin/catalog')->group(function () {
            Route::middleware('permission:catalog.products.update')->controller(\Modules\Catalog\Http\Controllers\EditorToolsController::class)->group(function () {
                Route::get('editor-tools', 'index');
                Route::get('editor-tools/settings', 'settings');
                Route::put('editor-tools/settings', 'updateSettings');
                Route::post('editor-tools', 'save');
                Route::get('editor-tools/{id}/preview', 'preview')->whereNumber('id');
                Route::post('editor-tools/{id}/publish', 'publish')->whereNumber('id');
            });
            Route::prefix('discounts')->controller(\Modules\Catalog\Http\Controllers\DiscountController::class)
                ->middleware('permission:catalog.products.update')->group(function () {
                    Route::get('', 'index');
                    Route::post('preview', 'preview');
                    Route::post('', 'apply');
                });
            Route::prefix('bulk')->controller(\Modules\Catalog\Http\Controllers\CatalogBulkController::class)
                ->middleware('permission:catalog.variants.view')->group(function () {
                    Route::get('', 'index');
                    Route::get('export', 'export');
                    Route::get('{id}', 'show')->whereNumber('id');
                    Route::post('preview', 'preview');
                    Route::post('apply', 'apply');
                });
            Route::prefix('prices')->controller(PriceTableController::class)->group(function () {
                Route::middleware('permission:catalog.variants.view')->group(function () {
                    Route::get('', 'index');
                    Route::get('{id}', 'show')->whereNumber('id');
                    Route::get('{id}/versions/{revision}', 'history')->whereNumber(['id', 'revision']);
                    Route::post('{id}/simulate', 'simulate')->whereNumber('id');
                });
                Route::put('{id}', 'apply')->whereNumber('id')->middleware('permission:catalog.variants.manage');
                Route::put('approval/{id}', 'approve')->whereNumber('id')->middleware('permission:designers.products.approve');
            });
            Route::middleware('permission:designers.designs.view')->prefix('designs')->controller(CatalogDesignController::class)->group(function () {
                Route::get('', 'index');
                Route::get('{design}/versions/{version}', 'show')->whereNumber(['design', 'version']);
                Route::get('{design}/versions/{version}/preview', 'preview')->whereNumber(['design', 'version']);
                foreach (['approve', 'reject', 'deactivate', 'reactivate', 'settings'] as $action) {
                    $permission = $action === 'reject' ? 'reject' : 'approve';
                    Route::post("{design}/versions/{version}/$action", [\Modules\Catalog\Http\Controllers\Api\V1\DesignController::class, 'review'])
                        ->whereNumber(['design', 'version'])->defaults('action', $action)->defaults('catalog_review', true)
                        ->middleware("permission:designers.designs.$permission")->name("admin.designs.catalog.$action");
                }
            });
            Route::controller(\Modules\Catalog\Http\Controllers\ProductPageAdminController::class)->group(function () {
                Route::get('products/{id}/page', 'show')->whereNumber('id')->middleware('permission:catalog.products.view');
                Route::put('products/{id}/page', 'save')->whereNumber('id')->middleware('permission:catalog.products.update');
                Route::get('restock-requests', 'restock')->middleware('permission:catalog.variants.view');
            });
            Route::prefix('ready-products')->group(function () {
                Route::get('form', [ReadyCatalogController::class, 'form'])->middleware('permission:catalog.products.create');
                Route::get('{id}', [ReadyCatalogController::class, 'form'])->whereNumber('id')->middleware('permission:catalog.products.view');
                Route::middleware('permission:designers.designs.view')->group(function () {
                    Route::get('source/{id}', [ReadyCatalogController::class, 'source'])->whereNumber('id')->middleware('permission:catalog.products.view');
                    Route::post('source/{id}/design', [ReadyCatalogController::class, 'uploadDesign'])->whereNumber('id')
                        ->middleware(['permission:catalog.products.create|catalog.products.update', 'permission:catalog.images.manage', 'throttle:30,1']);
                    Route::post('', [ReadyCatalogController::class, 'save'])->middleware(['permission:catalog.products.create', 'permission:catalog.variants.manage', 'permission:catalog.images.manage']);
                    Route::put('{id}', [ReadyCatalogController::class, 'save'])->whereNumber('id')->middleware(['permission:catalog.products.update', 'permission:catalog.variants.manage', 'permission:catalog.images.manage']);
                });
            });
            Route::prefix('raw-products')->group(function () {
                Route::get('', [RawCatalogController::class, 'index'])->middleware('permission:catalog.products.view');
                Route::get('form', [RawCatalogController::class, 'form'])->middleware('permission:catalog.products.create');
                Route::put('draft/{id}', [RawCatalogController::class, 'draft'])->whereNumber('id');
                Route::get('media', [RawCatalogController::class, 'library'])->middleware('permission:catalog.images.manage');
                Route::post('media', [RawCatalogController::class, 'upload'])->middleware(['permission:catalog.images.manage', 'throttle:30,1']);
                Route::get('media/{id}/file', [RawCatalogController::class, 'download'])->whereNumber('id')->middleware('permission:catalog.images.view');
                Route::get('{id}', [RawCatalogController::class, 'form'])->whereNumber('id')->middleware('permission:catalog.products.view');
                Route::post('', [RawCatalogController::class, 'save'])->middleware('permission:catalog.products.create');
                Route::put('{id}', [RawCatalogController::class, 'save'])->whereNumber('id')->middleware('permission:catalog.products.update');
            });
            Route::middleware('permission:catalog.filters.manage')->group(function () {
                Route::get('filters', [CatalogFilterController::class, 'settings']);
                Route::put('filters', [CatalogFilterController::class, 'update']);
                Route::get('filters/products', [ManageTaxonomyController::class, 'choices'])->defaults('type', 'collection');
                Route::get('filter-library', [CategoryFilterController::class, 'library']);
                Route::post('filter-library', [CategoryFilterController::class, 'store']);
                Route::put('filter-library/{id}', [CategoryFilterController::class, 'update'])->whereNumber('id');
            });
            Route::get('categories/{id}/filters', [CategoryFilterController::class, 'category'])
                ->whereNumber('id')->middleware('permission:catalog.categories.update');
            Route::get('categories/{id}/attribute-fields', [CategoryFilterController::class, 'fields'])
                ->whereNumber('id')->middleware('permission:catalog.products.create|catalog.products.update');
            Route::get('taxonomy-designers', [ManageTaxonomyController::class, 'designers'])->middleware('permission:catalog.taxonomies.view');
            Route::controller(\Modules\Catalog\Http\Controllers\CollectionPanelController::class)->group(function () {
                Route::get('collection-settings', 'settings')->middleware('permission:catalog.taxonomies.view');
                Route::put('collection-settings', 'saveSettings')->middleware('permission:catalog.taxonomies.moderate');
                Route::put('collection-order', 'order')->middleware('permission:catalog.taxonomies.update');
            });
            foreach (['collection', 'tag'] as $type) {
                $resource = $type.'s';
                foreach (['' => 'index', '/products' => 'choices', '/{id}' => 'show'] as $suffix => $action) {
                    Route::get($resource.$suffix, [ManageTaxonomyController::class, $action])->defaults('type', $type)
                        ->whereNumber('id')->middleware('permission:catalog.taxonomies.view');
                }
                Route::middleware('throttle:60,1,admin-taxonomy')->group(function () use ($type, $resource) {
                    Route::post($resource, [ManageTaxonomyController::class, 'save'])->defaults('type', $type)
                        ->middleware('permission:catalog.taxonomies.create');
                    $permissions = ['update', 'publish', 'membership', 'moderate', 'image'];
                    $any = implode('|', array_map(fn ($action) => "catalog.taxonomies.$action", $permissions));
                    Route::put("$resource/{id}", [ManageTaxonomyController::class, 'save'])->whereNumber('id')
                        ->defaults('type', $type)->middleware("permission:$any");
                    Route::delete("$resource/{id}", [ManageTaxonomyController::class, 'destroy'])->whereNumber('id')
                        ->defaults('type', $type)->middleware('permission:catalog.taxonomies.delete');
                });
            }
        });
        foreach (['product' => 'products', 'category' => 'categories'] as $type => $resource) {
            $middleware = [...$admin, 'permission:'.AdminTranslationService::permission($type)];
            Route::middleware($middleware)->patch("/api/v1/admin/catalog/$resource/{id}/translations/{locale}/publication",
                [TranslationPublicationController::class, 'change'])->whereNumber('id')->defaults('entityType', $type);
            Route::middleware($middleware)->post("/api/v1/admin/catalog/$resource/translation-publication",
                [TranslationPublicationController::class, 'bulk'])->defaults('entityType', $type);
        }
        Route::middleware([...$admin, 'permission:catalog.variants.manage'])->post('/api/v1/admin/variants', [\Modules\Catalog\Http\Controllers\VariantController::class, 'store']);
        Route::middleware([...$admin, 'permission:catalog.variants.manage'])->put('/api/v1/admin/variants/{id}', [\Modules\Catalog\Http\Controllers\VariantController::class, 'update'])->whereNumber('id');
        Route::middleware([...$admin, 'permission:catalog.inventory.adjust'])->post('/api/v1/admin/variants/{id}/inventory', [\Modules\Catalog\Http\Controllers\VariantController::class, 'adjustInventory'])->whereNumber('id');
        Route::middleware([...$admin, 'permission:catalog.variants.view'])->get('/api/v1/admin/variants/{id}/inventory-history', [\Modules\Catalog\Http\Controllers\VariantController::class, 'history'])->whereNumber('id');
        Route::middleware('api')->get('/api/v1/languages', fn () => response()->json(\Illuminate\Support\Facades\DB::table('languages')
            ->crossJoin('language_settings')->where('languages.is_active',true)
            ->select('languages.code','languages.name','languages.direction','languages.is_active','languages.position')
            ->selectRaw('CASE WHEN languages.code = language_settings.default_code THEN 1 ELSE 0 END AS is_default')
            ->orderBy('languages.position')->orderBy('languages.code')->get()->map(function ($language) {
                $language->is_active=(bool)$language->is_active; $language->is_default=(bool)$language->is_default; return $language;
            })));
        Route::middleware('api')->get('/api/v1/products/{id}/details', [\Modules\Catalog\Http\Controllers\ProductShowController::class, 'details'])->whereNumber('id');
        Route::middleware('api')->get('/api/v1/products/{id}/rows', [\Modules\Catalog\Http\Controllers\ProductShowController::class, 'rows'])->whereNumber('id');
        Route::middleware('api')->get('/api/v1/products/{slug}', \Modules\Catalog\Http\Controllers\ProductShowController::class);
        Route::middleware('api')->get('/api/v1/raw-products/{slug}', [RawCatalogController::class, 'publicItem']);
        Route::middleware('api')->get('/api/v1/raw-products/{slug}/page', [RawCatalogController::class, 'publicPage']);
        Route::middleware('api')->get('/api/v1/editor', [RawCatalogController::class, 'editor']);
        Route::middleware('api')->get('/api/v1/editor/{slug}', [RawCatalogController::class, 'editorModel']);
        Route::middleware(['api', 'throttle:180,1'])->prefix('api/v1/editor-projects')
            ->controller(\Modules\Catalog\Http\Controllers\EditorProjectController::class)->group(function () {
                Route::get('', 'index');
                Route::post('', 'create');
                Route::get('{id}', 'show')->whereUuid('id');
                Route::get('{id}/model/{slug}', 'model')->whereUuid('id');
                Route::put('{id}', 'save')->whereUuid('id');
                Route::delete('{id}', 'remove')->whereUuid('id');
                Route::post('{id}/claim', 'claim')->whereUuid('id');
                Route::post('{id}/copy', 'copy')->whereUuid('id');
                Route::patch('{id}', 'rename')->whereUuid('id');
                Route::put('{id}/assets/{hash}', 'upload')->whereUuid('id')->where('hash', '[0-9a-f]{64}');
                Route::get('{id}/assets/{hash}', 'asset')->whereUuid('id')->where('hash', '[0-9a-f]{64}');
                Route::post('{id}/print', 'print')->whereUuid('id');
                Route::get('{id}/print/{item}/{page}', 'output')->whereUuid('id')->whereNumber(['item', 'page']);
            });
        Route::middleware('api')->controller(\Modules\Catalog\Http\Controllers\DesignPageController::class)->group(function () {
            Route::get('/api/v1/design-pages/{slug}', 'show');
            Route::get('/api/v1/editor/{slug}/designs', 'editor');
        });
        Route::middleware('api')->get('/api/v1/editor/{slug}/model3d', [RawCatalogController::class, 'editorMockup']);
        Route::middleware('api')->get('/api/v1/editor-assets/{id}', [\Modules\Catalog\Http\Controllers\EditorToolsController::class, 'asset'])->whereNumber('id');
        Route::middleware(['api', 'throttle:120,1'])->post('/api/v1/catalog/quote', PriceQuoteController::class);
        Route::middleware('api')->get('/api/v1/raw-products/{slug}/guide/{id}', [RawCatalogController::class, 'publicGuide'])->whereNumber('id');
        Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:customer,designer', 'throttle:30,1'])
            ->post('/api/v1/raw-products/{id}/restock', [RawCatalogController::class, 'subscribe'])->whereNumber('id');
        Route::middleware('api')->get('/api/v1/products/{id}/localized-slug', [\Modules\Catalog\Http\Controllers\ProductShowController::class, 'localizedSlug'])->whereNumber('id');
        $feedback = \Modules\Catalog\Http\Controllers\PublicFeedbackController::class;
        Route::middleware('api')->controller($feedback)->group(function () {
            Route::get('/api/v1/catalog-reviews/{type}/{id}', 'reviews')->whereIn('type', ['ready', 'raw'])->whereNumber('id');
            Route::get('/api/v1/catalog-questions/{type}/{id}', 'questions')->whereIn('type', ['ready', 'raw'])->whereNumber('id');
            Route::get('/api/v1/review-images/{review}/{image}', 'image')->whereNumber('review')->whereUuid('image');
        });
        Route::middleware(['set-locale', 'api', 'auth:api', 'ensure-user-active', 'check-user-type:customer,designer'])
            ->prefix('api/{lang}/v1/account')->controller(\Modules\Catalog\Http\Controllers\AccountFeedbackController::class)->group(function () {
                Route::get('reviews', 'index');
                Route::get('reviews/state/{type}/{id}', 'state')->whereIn('type', ['ready', 'raw'])->whereNumber('id');
                Route::post('reviews/{type}/{id}', 'submit')->whereIn('type', ['ready', 'raw'])->whereNumber('id')->middleware('throttle:20,1,reviews');
                Route::delete('reviews/{id}', 'destroy')->whereNumber('id');
                Route::get('reviews/{id}/images/{image}', 'image')->whereNumber('id')->whereUuid('image');
                Route::post('questions/{type}/{id}', 'ask')->whereIn('type', ['ready', 'raw'])->whereNumber('id')->middleware('throttle:10,1,questions');
                Route::delete('questions/{id}', 'destroyQuestion')->whereNumber('id');
            });
        Route::middleware([...$admin, 'permission:panel.reviews.view'])->prefix('api/v1/admin/reviews')
            ->controller(\Modules\Catalog\Http\Controllers\ReviewQueueController::class)->group(function () {
                Route::get('images/{id}/{image}', 'image')->whereNumber('id')->whereUuid('image');
                Route::get('studio', 'studio');
                Route::get('{kind}', 'index')->whereIn('kind', ['review', 'question', 'collection', 'profile']);
                Route::get('{kind}/{id}', 'show')->whereIn('kind', ['review', 'question', 'collection', 'profile'])->whereNumber('id');
                Route::post('{kind}/{id}', 'decide')->whereIn('kind', ['review', 'question', 'collection', 'profile'])->whereNumber('id')
                    ->middleware('permission:panel.reviews.approve');
            });
        Route::middleware(['api', 'throttle:60,1,header-search'])->get('/api/v1/search-suggestions',
            \Modules\Catalog\Http\Controllers\HeaderSearchController::class);
        Route::middleware('api')->get('/api/v1/catalog-listing', \Modules\Catalog\Services\StorefrontListing::class);
        Route::middleware('api')->get('/api/v1/products', ProductIndexController::class);
        Route::middleware('api')->get('/api/v1/catalog-filters', [CatalogFilterController::class, 'index']);
        Route::middleware('api')->group(function () {
            Route::get('/api/v1/catalog-sitemap/collections', [PublicTaxonomyController::class, 'sitemap']);
            Route::get('/api/v1/collections', [PublicTaxonomyController::class, 'index']);
            Route::post('/api/v1/collection-views', [PublicTaxonomyController::class, 'view'])->middleware('throttle:60,1,collection-views');
            Route::get('/api/v1/collections/{slug}', [PublicTaxonomyController::class, 'adminCollection']);
            Route::get('/api/v1/designers/{designerSlug}/collections/{slug}', [PublicTaxonomyController::class, 'designerCollection']);
            Route::get('/api/v1/designers/{designerSlug}/tags/{slug}', [PublicTaxonomyController::class, 'designerTag']);
        });
        Route::middleware('api')->get('/api/v1/categories', [\Modules\Catalog\Http\Controllers\CategoryController::class, 'index']);
        Route::middleware('api')->get('/api/v1/categories/{slug}', [\Modules\Catalog\Http\Controllers\CategoryController::class, 'show']);
        Route::middleware(['api', 'auth:api', 'ensure-user-active', 'check-user-type:admin', 'permission:catalog.categories.create'])
            ->post('/api/v1/categories', [\Modules\Catalog\Http\Controllers\CategoryController::class, 'store']);
        Route::middleware([...$admin, 'permission:catalog.products.view'])->get('/api/v1/admin/catalog/products', [\Modules\Catalog\Http\Controllers\AdminProductController::class, 'index']);
        Route::middleware([...$admin, 'permission:catalog.products.view'])->get('/api/v1/admin/catalog/products/{id}', [\Modules\Catalog\Http\Controllers\AdminProductController::class, 'show'])->whereNumber('id');
        Route::middleware([...$admin, 'permission:catalog.products.view', 'permission:panel.products.export'])
            ->get('/api/v1/admin/catalog/products/export', [\Modules\Catalog\Http\Controllers\AdminProductController::class, 'export']);
        Route::middleware([...$admin, 'permission:catalog.products.create'])->post('/api/v1/admin/catalog/products', [\Modules\Catalog\Http\Controllers\AdminProductController::class, 'store']);
        Route::middleware([...$admin, 'permission:catalog.products.update'])->put('/api/v1/admin/catalog/products/{id}', [\Modules\Catalog\Http\Controllers\AdminProductController::class, 'update'])->whereNumber('id');
        Route::middleware([...$admin, 'permission:catalog.variants.view'])->get('/api/v1/admin/catalog/products/{productId}/variants', [\Modules\Catalog\Http\Controllers\VariantController::class, 'index'])->whereNumber('productId');
        Route::middleware([...$admin, 'permission:catalog.images.view'])->get('/api/v1/admin/catalog/products/{productId}/images', [\Modules\Catalog\Http\Controllers\AdminProductImageController::class, 'index'])->whereNumber('productId');
        Route::middleware([...$admin, 'permission:catalog.images.manage'])->post('/api/v1/admin/catalog/products/{productId}/images', [\Modules\Catalog\Http\Controllers\AdminProductImageController::class, 'store'])->whereNumber('productId');
        Route::middleware([...$admin, 'permission:catalog.images.manage'])->post('/api/v1/admin/catalog/images/{id}/replace', [\Modules\Catalog\Http\Controllers\AdminProductImageController::class, 'replace'])->whereNumber('id');
        Route::middleware([...$admin, 'permission:catalog.images.manage'])->put('/api/v1/admin/catalog/products/{productId}/images/order', [\Modules\Catalog\Http\Controllers\AdminProductImageController::class, 'reorder'])->whereNumber('productId');
        Route::middleware([...$admin, 'permission:catalog.images.manage'])->delete('/api/v1/admin/catalog/images/{id}', [\Modules\Catalog\Http\Controllers\AdminProductImageController::class, 'destroy'])->whereNumber('id');
        Route::middleware([...$admin, 'permission:catalog.categories.view'])->get('/api/v1/admin/catalog/categories', [\Modules\Catalog\Http\Controllers\AdminCategoryController::class, 'index']);
        Route::middleware([...$admin, 'permission:catalog.categories.view'])->get('/api/v1/admin/catalog/categories/{id}', [\Modules\Catalog\Http\Controllers\AdminCategoryController::class, 'show'])->whereNumber('id');
        Route::middleware([...$admin, 'permission:catalog.categories.create'])->post('/api/v1/admin/catalog/categories', [\Modules\Catalog\Http\Controllers\AdminCategoryController::class, 'store']);
        Route::middleware([...$admin, 'permission:catalog.categories.update'])->put('/api/v1/admin/catalog/categories/{id}', [\Modules\Catalog\Http\Controllers\AdminCategoryController::class, 'update'])->whereNumber('id');
        Route::middleware([...$admin, 'permission:catalog.categories.update'])->put('/api/v1/admin/catalog/categories/order', [\Modules\Catalog\Http\Controllers\AdminCategoryController::class, 'reorder']);
    }
}
