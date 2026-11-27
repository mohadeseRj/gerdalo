<?php
// Local integration fixture, stored in the real catalog. Never runs against a remote DB.
require __DIR__.'/../vendor/autoload.php';
$app=require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\DB;
$c=DB::connection();
if (!app()->environment('local') || $c->getDriverName() !== 'mysql' || !in_array($c->getConfig('host'), ['localhost','127.0.0.1','::1'], true)) throw new RuntimeException('Local loopback MySQL only');
$slug='detail-browser-fixture';
if (($argv[1] ?? '') === 'cleanup') {
    $m=DB::table('product_models')->where('slug',$slug)->value('id');
    if ($m) DB::transaction(function () use ($m,$slug) {
        DB::table('products')->where('product_model_id',$m)->delete();
        DB::table('catalog_variants')->where('product_model_id',$m)->delete();
        DB::table('product_models')->where('id',$m)->delete();
        DB::table('catalog_categories')->where('slug',$slug)->delete();
    });
    exit;
}
if (DB::table('product_models')->where('slug',$slug)->exists()) throw new RuntimeException('Fixture already exists; clean it explicitly first');
DB::transaction(function () use ($slug) {
    $c=DB::table('catalog_categories')->insertGetId(['name'=>'Browser fixture','slug'=>$slug]);
    $m=DB::table('product_models')->insertGetId(['category_id'=>$c,'name'=>'Fixture','slug'=>$slug]);
    foreach ([[6,true],[3,true],[0,true],[5,false]] as $i=>[$stock,$active]) DB::table('catalog_variants')->insert(['product_model_id'=>$m,'sku'=>$slug.$i,'price_toman'=>101+$i*100,'stock'=>$stock,'is_active'=>$active,'color'=>'Blue','size'=>['M','L','XL','S'][$i],'model'=>'Classic']);
    foreach ([$slug,$slug.'-related'] as $s) {
        $p=DB::table('products')->insertGetId(['product_model_id'=>$m,'name'=>'Browser product','title'=>'Browser product title','description'=>'Real catalog integration fixture description.','slug'=>$s,'published_at'=>'2020-01-01','discount_percent'=>50,'main_image_url'=>'/demo/products/product-1.webp']);
        DB::table('product_images')->insert(['product_id'=>$p,'url'=>'/demo/products/product-2.webp','alt'=>'Side image','position'=>1]);
    }
});
echo "Fixture created\n";
