<?php

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Models\Product;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$db = DB::connection();
if (! app()->environment('testing') || $db->getDriverName() !== 'sqlite'
    || ! preg_match('/^gerdalo-designer-test-[a-zA-Z0-9-]+\.sqlite$/', basename($db->getDatabaseName()))) {
    throw new RuntimeException('Use testing and a disposable SQLite database named gerdalo-designer-test-*.sqlite.');
}

DB::transaction(function () {
    DB::table('languages')->whereIn('code', ['fa', 'en'])->update(['is_active' => true]);
    foreach (range(1, 26) as $number) {
        $slug = sprintf('directory-sample-%02d', $number);
        $name = sprintf('Directory sample %02d', $number);
        if (User::query()->where('email', "$slug@example.test")->exists()) {
            continue;
        }
        $designer = new User([
            'first_name' => 'Directory', 'last_name' => "Sample $number",
            'email' => "$slug@example.test", 'password' => Str::random(40),
            'type' => User::TYPE_DESIGNER, 'is_active' => true,
        ]);
        $designer->forceFill([
            'designer_status' => DesignerAccess::APPROVED,
            'phone' => $number === 1 ? '09129998877' : null,
            'created_at' => now()->subDays(30 - $number),
        ])->save();
        foreach (['fa', 'en'] as $locale) {
            $designer->translations()->create([
                'entity_type' => 'designer', 'locale' => $locale, 'status' => 'published',
                'name' => $name, 'slug' => "$slug-$locale", 'description' => '<p>Public <strong>sample bio</strong>.</p>',
            ]);
        }
        // "popular" ranks by paid units (F-473), not by the number of works.
        if ($number === 1) {
            DB::table('catalog_sales')->insert(['type' => 'designer', 'item_id' => $designer->id, 'units' => 3]);
        }
        foreach (range(1, $number === 1 ? 3 : 1) as $sequence) {
            $product = Product::create([
                'designer_id' => $designer->id, 'slug' => "$slug-product-$sequence", 'name' => 'Directory sample product',
                'status' => 'published', 'is_visible' => true, 'published_at' => now()->subDay(),
            ]);
            foreach (['fa', 'en'] as $locale) {
                $product->translations()->create([
                    'entity_type' => 'product', 'locale' => $locale, 'status' => 'published',
                    'name' => $product->name, 'slug' => "$slug-product-$sequence-$locale",
                ]);
            }
        }
    }
});
