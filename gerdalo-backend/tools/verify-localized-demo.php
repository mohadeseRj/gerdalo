<?php
// Disposable local MySQL verification. Never reuses or clears an existing database.
require __DIR__.'/../vendor/autoload.php';
$app=require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Artisan;
if (!app()->environment('local') || DB::connection()->getDriverName() !== 'mysql' || !in_array(DB::connection()->getConfig('host'),['localhost','127.0.0.1','::1'],true)) throw new RuntimeException('Local MySQL only');
$schema='gerdalo_b02a_test_'.bin2hex(random_bytes(6));
$server=DB::connection()->getPdo();
$server->exec("CREATE DATABASE `$schema` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
try {
    config(['database.connections.mysql.database'=>$schema]); DB::purge('mysql');
    if (Artisan::call('migrate',['--force'=>true]) !== 0) throw new RuntimeException(Artisan::output());
    (new Database\Seeders\DemoProductSeeder)->run();
    if (DB::table('products')->count() !== 12 || DB::table('catalog_variants')->count() !== 48) throw new RuntimeException('Wrong demo counts');
    $kernel=$app->make(Illuminate\Contracts\Http\Kernel::class);
    foreach (['fa','en'] as $locale) {
        $response=$kernel->handle(Illuminate\Http\Request::create('/api/v1/products?locale='.$locale,'GET',[],[],[],['HTTP_ACCEPT'=>'application/json']));
        $data=json_decode($response->getContent(),true);
        if ($response->getStatusCode() !== 200 || $data['total'] !== ($locale === 'fa' ? 9 : 8)) throw new RuntimeException('Public demo failed');
    }
    $response=$kernel->handle(Illuminate\Http\Request::create('/api/v1/products/demo-product-3?locale=en','GET',[],[],[],['HTTP_ACCEPT'=>'application/json']));
    if ($response->getStatusCode() !== 404) throw new RuntimeException('Untranslated product must return 404');
    foreach ([
        ['demo-product-3', 'fa', 200], ['en-demo-product-4', 'en', 200],
        ['demo-product-4', 'fa', 404], ['en-demo-product-5', 'en', 404],
    ] as [$slug, $locale, $status]) {
        $route = "/api/v1/products/$slug?locale=$locale";
        $response = $kernel->handle(Illuminate\Http\Request::create($route, 'GET', [], [], [], ['HTTP_ACCEPT'=>'application/json']));
        if ($response->getStatusCode() !== $status) throw new RuntimeException("Unexpected status for $route");
    }
    try { DB::table('languages')->where('code','fa')->update(['is_active'=>false]); throw new RuntimeException('Default guard failed'); }
    catch (Illuminate\Database\QueryException $expected) {}
    echo 'PASS MySQL migrations, bilingual demo (12 products / 48 variants), locale isolation and default guard'.PHP_EOL;
} finally {
    DB::disconnect('mysql');
    // Only the exact random database created above can be removed.
    if (preg_match('/^gerdalo_b02a_test_[a-f0-9]{12}$/D',$schema)) $server->exec("DROP DATABASE `$schema`");
}
