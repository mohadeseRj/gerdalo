<?php

use Illuminate\Support\Facades\DB;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
use Modules\Users\Models\User;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Models\BlogCategory;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$db = DB::connection();
if (! $app->environment('testing') || $db->getDriverName() !== 'sqlite'
    || ! preg_match('/^gerdalo-homepage-browser-[a-zA-Z0-9-]+\.sqlite$/', basename($db->getDatabaseName()))) {
    throw new RuntimeException('Use testing and a disposable SQLite database named gerdalo-homepage-browser-*.sqlite.');
}
foreach (['users', 'catalog_categories', 'products', 'blogs'] as $table) {
    if (DB::table($table)->exists()) {
        throw new RuntimeException('Homepage browser fixtures require an empty migrated database.');
    }
}

$app->make(RolesAndPermissionsSeeder::class)->run();
DB::transaction(function () {
    $admin = User::create([
        'email' => 'home-browser@example.test', 'password' => bcrypt('LocalFixtureTest2026!'),
        'first_name' => 'Home', 'last_name' => 'Editor', 'type' => User::TYPE_ADMIN, 'is_active' => true, 'phone' => '09120000002',
    ]);
    $admin->markEmailAsVerified();
    $admin->assignRole('content-editor');

    foreach (range(1, 15) as $index) {
        $category = DB::table('catalog_categories')->insertGetId([
            'name' => "Sample category $index", 'slug' => "category-$index", 'position' => $index,
        ]);
        foreach (['fa', 'en'] as $locale) {
            DB::table('content_translations')->insert([
                'entity_type' => 'category', 'category_id' => $category, 'locale' => $locale, 'status' => 'published',
                'name' => $locale === 'fa' ? "دستهٔ آزمایشی شماره $index" : "Sample category number $index",
                'slug' => "category-$index-$locale",
            ]);
        }
        $model = DB::table('product_models')->insertGetId([
            'category_id' => $category, 'name' => "Model $index", 'slug' => "model-$index",
        ]);
        DB::table('catalog_variants')->insert([
            'product_model_id' => $model, 'sku' => "variant-$index", 'price_toman' => 1000, 'stock' => 2,
        ]);
        $product = DB::table('products')->insertGetId([
            'product_model_id' => $model, 'name' => "Home product $index", 'slug' => "home-product-$index",
            'published_at' => now()->subDays(16 - $index), 'discount_percent' => 25,
        ]);
        foreach ($index === 15 ? ['fa'] : ['fa', 'en'] as $locale) {
            DB::table('content_translations')->insert([
                'entity_type' => 'product', 'product_id' => $product, 'locale' => $locale, 'status' => 'published',
                'name' => $locale === 'fa' ? "محصول آزمایشی $index" : "Home product $index",
                'slug' => "home-product-$index-$locale",
            ]);
        }
    }

    $journal = BlogCategory::create(['name' => 'Journal', 'slug' => 'journal']);
    foreach (['fa', 'en'] as $locale) {
        foreach (range(1, 13) as $index) {
            Blog::create([
                'title' => $locale === 'fa' ? "مقالهٔ آزمایشی $index" : "Home blog post $index",
                'slug' => "home-blog-$locale-$index", 'locale' => $locale,
                'blog_category_id' => $journal->id, 'published_at' => now()->subDays(14 - $index),
            ]);
        }
    }
});
