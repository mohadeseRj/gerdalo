<?php

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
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
if (DB::table('users')->exists() || DB::table('products')->exists()) {
    throw new RuntimeException('Designer browser fixtures require an empty migrated database.');
}

app(RolesAndPermissionsSeeder::class)->run();
DB::transaction(function () {
    $password = Hash::make('Designer-fixture-123');
    $admin = User::create([
        'email' => 'designer-test-admin@example.test', 'password' => $password, 'type' => User::TYPE_ADMIN, 'phone' => '09120000001',
        'first_name' => 'Fixture', 'last_name' => 'Admin', 'is_active' => true,
    ]);
    $admin->markEmailAsVerified();
    $admin->assignRole('super-admin');

    $buyer = User::create([
        'email' => 'designer-test-buyer@example.test', 'password' => $password, 'type' => User::TYPE_CUSTOMER,
        'first_name' => 'Fixture', 'last_name' => 'Buyer', 'is_active' => true, 'phone' => '09111112340',
    ]);

    // The studio opens only for a verified email (or a phone-only account).
    $buyer->markEmailAsVerified();

    $workflow = User::create([
        'email' => 'designer-test-workflow@example.test', 'password' => $password, 'type' => User::TYPE_DESIGNER,
        'first_name' => 'Fixture', 'last_name' => 'Workflow', 'is_active' => true, 'phone' => '09111112341',
    ]);
    $workflow->forceFill(['designer_status' => DesignerAccess::APPROVED, 'email_verified_at' => now()])->save();
    $workflow->assignRole('designer');
    DB::table('designer_terms_acceptances')->insert(['designer_id' => $workflow->id, 'version' => 1, 'accepted_at' => now()]);
    $category = DB::table('catalog_categories')->insertGetId(['name' => 'Mugs', 'slug' => 'browser-mugs']);
    $model = DB::table('product_models')->insertGetId([
        'category_id' => $category, 'name' => 'Browser mug model', 'slug' => 'browser-raw-mug', 'product_type' => 'mug',
    ]);
    // Published price table: 50,000 production plus 4,000 design at factor 1.
    DB::table('product_models')->where('id', $model)->update(['price_ready' => true, 'price_revision' => 1]);
    DB::table('catalog_price_versions')->insert(['model_id' => $model, 'revision' => 1, 'editor' => 'fixture', 'created_at' => now(), 'rates' => json_encode([
        'production' => [['from' => 1, 'amount' => 50000]], 'design' => [['from' => 1, 'amount' => 4000]], 'platform' => [['from' => 1, 'amount' => 0]],
        'packaging' => [['from' => 1, 'amount' => 0]], 'rate' => 0, 'factor' => 100, 'include_print' => false, 'additions' => [],
    ])]);
    DB::table('catalog_variants')->insert(['product_model_id' => $model, 'sku' => 'BROWSER-MUG', 'price_toman' => 50000, 'stock' => 7]);
    DB::table('designer_product_types')->insert([
        'product_type' => 'mug', 'min_width' => 80, 'min_height' => 80, 'max_pixels' => 50000,
        'max_bytes' => 40000, 'share_min_toman' => 2000, 'share_max_toman' => 10000,
    ]);

    foreach (['fixture' => DesignerAccess::APPROVED, 'pending' => DesignerAccess::PENDING, 'disabled' => DesignerAccess::DISABLED] as $code => $status) {
        $profile = User::create([
            'email' => "designer-test-$code@example.test", 'password' => $password, 'type' => User::TYPE_DESIGNER,
            'first_name' => 'طراح', 'last_name' => 'آزمایشی', 'is_active' => true,
            'phone' => ['fixture' => '09111112345', 'pending' => '09111112342'][$code] ?? null,
        ]);
        $profile->forceFill(['designer_status' => $status, 'email_verified_at' => now()])->save();
        $profile->assignRole('designer');
        foreach (['fa', 'en'] as $locale) {
            $profile->translations()->create([
                'entity_type' => 'designer', 'locale' => $locale, 'slug' => "designer-$code-$locale",
                'name' => $locale === 'fa' ? 'طراح آزمایشی فارسی' : 'Fixture English Designer',
                'description' => $locale === 'fa' ? '<p>متن <strong>زندگی‌نامه</strong></p>' : '<p>English <strong>biography</strong></p>',
                'status' => 'published',
            ]);
        }
        if ($status === DesignerAccess::PENDING) {
            continue;
        }
        if ($code === 'fixture') {
            DB::table('designer_terms_acceptances')->insert(['designer_id' => $profile->id, 'version' => 1, 'accepted_at' => now()]);
        }
        $productId = DB::table('products')->insertGetId([
            'designer_id' => $profile->id, 'name' => 'محصول آزمایشی', 'slug' => "product-$code-fa",
            'status' => 'published', 'is_visible' => true, 'published_at' => now()->subDay(),
            'review_status' => $code === 'fixture' ? 'approved' : null,
            'product_model_id' => $code === 'fixture' ? $model : null,
        ]);
        DB::table('content_translations')->insert([
            'entity_type' => 'product', 'product_id' => $productId, 'locale' => 'fa',
            'name' => 'محصول آزمایشی', 'slug' => "product-$code-fa", 'status' => 'published',
        ]);
    }
});
