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
        'email' => 'designer-test-admin@example.test', 'password' => $password, 'type' => User::TYPE_ADMIN,
        'first_name' => 'Fixture', 'last_name' => 'Admin', 'is_active' => true,
    ]);
    $admin->markEmailAsVerified();
    $admin->assignRole('super-admin');

    foreach (['fixture' => DesignerAccess::APPROVED, 'pending' => DesignerAccess::PENDING, 'disabled' => DesignerAccess::DISABLED] as $code => $status) {
        $profile = User::create([
            'email' => "designer-test-$code@example.test", 'password' => $password, 'type' => User::TYPE_DESIGNER,
            'first_name' => 'طراح', 'last_name' => 'آزمایشی', 'is_active' => $status === DesignerAccess::APPROVED,
            'phone' => $code === 'fixture' ? '09111112345' : null,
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
        $productId = DB::table('products')->insertGetId([
            'designer_id' => $profile->id, 'name' => 'محصول آزمایشی', 'slug' => "product-$code-fa",
            'status' => 'published', 'is_visible' => true, 'published_at' => now()->subDay(),
        ]);
        DB::table('content_translations')->insert([
            'entity_type' => 'product', 'product_id' => $productId, 'locale' => 'fa',
            'name' => 'محصول آزمایشی', 'slug' => "product-$code-fa", 'status' => 'published',
        ]);
    }
});
