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
    foreach ([
        'fa'=>['name'=>'دسته مرورگر','slug'=>$slug.'-category'],
        'en'=>['name'=>'Browser category','slug'=>'en-'.$slug.'-category'],
    ] as $locale=>$translation) DB::table('content_translations')->insert(['status'=>'published','entity_type'=>'category','category_id'=>$c,'locale'=>$locale]+$translation);
    $m=DB::table('product_models')->insertGetId(['category_id'=>$c,'name'=>'Fixture','slug'=>$slug]);
    foreach ([[6,true],[3,true],[0,true],[5,false]] as $i=>[$stock,$active]) {
        $v=DB::table('catalog_variants')->insertGetId(['product_model_id'=>$m,'sku'=>$slug.$i,'price_toman'=>101+$i*100,'stock'=>$stock,'is_active'=>$active,'color'=>'Blue','size'=>['M','L','XL','S'][$i],'model'=>'Classic']);
        foreach (['fa'=>['color'=>'آبی','size'=>['متوسط','بزرگ','خیلی بزرگ','کوچک'][$i],'model'=>'کلاسیک'], 'en'=>['color'=>'Blue','size'=>['M','L','XL','S'][$i],'model'=>'Classic']] as $locale=>$translation) {
            DB::table('content_translations')->insert(['status'=>'published','entity_type'=>'variant','variant_id'=>$v,'locale'=>$locale]+$translation);
        }
    }
    foreach ([$slug,$slug.'-related'] as $s) {
        $p=DB::table('products')->insertGetId(['product_model_id'=>$m,'name'=>'Browser product','title'=>'Browser product title','description'=>'Real catalog integration fixture description.','slug'=>$s,'published_at'=>'2020-01-01','discount_percent'=>50,'main_image_url'=>'/demo/products/product-1.webp']);
        foreach ([
            'fa'=>['name'=>'محصول مرورگر','title'=>'عنوان محصول مرورگر','description'=>'توضیح واقعی محصول برای آزمون مرورگر.','slug'=>$s],
            'en'=>['name'=>'English browser product','title'=>'English browser product title','description'=>'English integration fixture description.','slug'=>'en-'.$s],
        ] as $locale=>$translation) DB::table('content_translations')->insert(['status'=>'published','entity_type'=>'product','product_id'=>$p,'locale'=>$locale]+$translation);
        $image=DB::table('product_images')->insertGetId(['product_id'=>$p,'url'=>'/demo/products/product-2.webp','alt'=>'Side image','position'=>1]);
        foreach (['fa'=>'تصویر جانبی فارسی','en'=>'English side image'] as $locale=>$alt) {
            DB::table('content_translations')->insert(['status'=>'published','entity_type'=>'image','image_id'=>$image,'locale'=>$locale,'alt'=>$alt]);
        }
    }
});
echo "Fixture created\n";
