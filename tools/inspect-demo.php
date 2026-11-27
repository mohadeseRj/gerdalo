<?php
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if (!$app->environment('local')) throw new RuntimeException('local only');
use Illuminate\Support\Facades\DB;
$version = DB::selectOne('SELECT VERSION() as version, @@tx_isolation as isolation_level');
echo json_encode($version).PHP_EOL;
foreach (['products','catalog_categories','product_models','catalog_variants'] as $t) echo $t.'='.DB::table($t)->count().PHP_EOL;
echo 'public='.DB::table('products')->whereNotNull('published_at')->where('published_at','<=',now())->count().PHP_EOL;
echo 'out_of_stock='.DB::table('catalog_variants')->where('stock',0)->count().PHP_EOL;
foreach(glob(public_path('demo/products/*.webp')) as $path) { $size=getimagesize($path); echo basename($path).' '.$size[0].'x'.$size[1].' '.filesize($path).PHP_EOL; }
