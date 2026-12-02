<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

class DemoProductSeeder extends Seeder
{
    public function run(): void
    {
        if (!app()->environment('local')) {
            throw new \RuntimeException('DemoProductSeeder is allowed only in local.');
        }
        $connection = DB::connection();
        if ($connection->getDriverName() !== 'mysql'
            || !in_array($connection->getConfig('host'), ['127.0.0.1', 'localhost', '::1'], true)) {
            throw new \RuntimeException('DemoProductSeeder requires local MySQL on loopback.');
        }
        foreach (['catalog_categories', 'product_models', 'catalog_variants', 'products', 'inventory_changes', 'content_translations'] as $table) {
            if (!Schema::hasTable($table)) {
                throw new \RuntimeException('Required catalog migrations are missing; no demo data written.');
            }
            if (DB::table($table)->exists()) {
                throw new \RuntimeException('Catalog is not empty; refusing to mix or overwrite existing data.');
            }
        }
        if (!Schema::hasColumn('products', 'description') || !Schema::hasTable('product_images') || !Schema::hasColumn('catalog_variants', 'color') || !Schema::hasColumn('products', 'main_image_url') || !Schema::hasColumn('product_models', 'product_type') || !Schema::hasColumn('content_translations', 'designer_id')) {
            throw new \RuntimeException('Product listing migration is missing; no demo data written.');
        }
        foreach (range(1, 12) as $number) {
            if (!is_file(public_path("demo/products/product-{$number}.webp"))) {
                throw new \RuntimeException('Local demo images are missing; no demo data written.');
            }
        }

        DB::transaction(function () {
            $designers = $this->designers();
            $categories = [];
            foreach (['tshirt' => 'تی‌شرت', 'mug' => 'ماگ', 'hoodie' => 'هودی', 'poster' => 'پوستر'] as $type => $name) {
                $categories[$type] = DB::table('catalog_categories')->insertGetId([
                    'name' => $name.' (دمو)', 'slug' => 'demo-'.$type, 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
            $items = [
                ['tshirt', 'تی‌شرت آفتاب', 350000, 12, 20, 'published'],
                ['mug', 'ماگ گردالو', 180000, 8, 0, 'published'],
                ['hoodie', 'هودی زمستان', 900000, 0, 15, 'published'],
                ['poster', 'پوستر طبیعت', 125000, 20, 10, 'published'],
                ['tshirt', 'تی‌شرت گل‌ها', 420000, 9, 0, 'published'],
                ['mug', 'ماگ گل‌های آبی', 240000, 15, 25, 'published'],
                ['hoodie', 'سویشرت ساده', 780000, 7, 0, 'published'],
                ['poster', 'پوستر گربه', 160000, 18, 5, 'published'],
                ['poster', 'پوستر دسته‌گل', 195000, 10, 30, 'published'],
                ['poster', 'پوستر کلاژ', 210000, 6, 0, 'published'],
                ['tshirt', 'تی‌شرت پیش‌نویس', 300000, 5, 0, 'draft'],
                ['mug', 'ماگ آینده', 220000, 6, 5, 'future'],
            ];
            foreach ($items as $index => [$type, $name, $price, $stock, $discount, $state]) {
                $slug = 'demo-product-'.($index + 1);
                $model = DB::table('product_models')->insertGetId([
                    'category_id' => $categories[$type], 'name' => $name.' (دمو)', 'slug' => $slug,
                    'product_type' => $type, 'created_at' => now(), 'updated_at' => now(),
                ]);
                DB::table('catalog_variants')->insert([
                    'product_model_id' => $model, 'sku' => 'DEMO-'.($index + 1), 'price_toman' => $price,
                    'color' => 'آبی', 'size' => 'M', 'model' => 'کلاسیک',
                    'stock' => $stock, 'is_active' => true, 'version' => 1, 'created_at' => now(), 'updated_at' => now(),
                ]);
                foreach ([['red', 'L', 4, true], ['black', 'XL', 0, true], ['white', 'S', 5, false]] as $v => [$color, $size, $available, $active]) {
                    DB::table('catalog_variants')->insert([
                        'product_model_id' => $model, 'sku' => 'DEMO-'.($index + 1).'-'.$v,
                        'price_toman' => $price + 25000, 'stock' => $stock === 0 ? 0 : $available,
                        'is_active' => $active, 'color' => $color, 'size' => $size, 'model' => 'classic',
                    ]);
                }
                $productId = DB::table('products')->insertGetId([
                    'designer_id' => match ($index + 1) {
                        1, 2, 4, 5, 11 => $designers[DesignerAccess::APPROVED],
                        6, 8 => $designers[DesignerAccess::DISABLED],
                        default => null,
                    },
                    'product_model_id' => $model, 'name' => $name.' (دمو)', 'title' => $name,
                    'description' => 'محصول نمایشی گردالو؛ برای بررسی رنگ، سایز و انتخاب هم‌زمان چند ترکیب.',
                    'status' => $state === 'draft' ? 'draft' : 'published',
                    'slug' => $slug, 'main_image_url' => '/demo/products/product-'.($index + 1).'.webp', 'discount_percent' => $discount,
                    'published_at' => match ($state) { 'draft' => null, 'future' => now()->addYears(10), default => now()->subDay() },
                    'created_at' => now(), 'updated_at' => now(),
                ]);
                DB::table('product_images')->insert([
                    'product_id' => $productId, 'url' => '/demo/products/product-'.($index + 1).'.webp',
                    'alt' => $name.' — تصویر جانبی نمایشی', 'position' => 1,
                ]);
            }
            foreach ($categories as $type => $categoryId) {
                $category = DB::table('catalog_categories')->find($categoryId);
                foreach (['fa','en'] as $locale) DB::table('content_translations')->insert([
                    'status'=>'published','entity_type'=>'category','category_id'=>$categoryId,'locale'=>$locale,
                    'name'=>$locale === 'fa' ? $category->name : ucfirst($type).' (demo)',
                    'slug'=>$locale === 'fa' ? $category->slug : 'en-'.$category->slug,
                ]);
            }
            foreach (DB::table('products')->get() as $product) {
                foreach (['fa','en'] as $locale) {
                    // Two products intentionally have a single language. The fifth has an English draft.
                    if (($locale === 'en' && $product->slug === 'demo-product-3')
                        || ($locale === 'fa' && $product->slug === 'demo-product-4')) continue;
                    $status = $locale === 'en' && $product->slug === 'demo-product-5' ? 'draft' : 'published';
                    DB::table('content_translations')->insert([
                        'status'=>$status,'entity_type'=>'product','product_id'=>$product->id,'locale'=>$locale,
                        'name'=>$locale === 'fa' ? $product->name : 'Demo product '.$product->id,
                        'title'=>$locale === 'fa' ? $product->title : 'Demo design '.$product->id,
                        'description'=>$locale === 'fa' ? $product->description : 'Demo product with multiple color and size combinations.',
                        'slug'=>$locale === 'fa' ? $product->slug : 'en-'.$product->slug,
                    ]);
                }
            }
            foreach (DB::table('catalog_variants')->get() as $variant) foreach (['fa','en'] as $locale) {
                $colors=['red'=>'قرمز','black'=>'مشکی','white'=>'سفید','آبی'=>'آبی'];
                DB::table('content_translations')->insert([
                    'status'=>'published','entity_type'=>'variant','variant_id'=>$variant->id,'locale'=>$locale,
                    'color'=>$locale === 'fa' ? ($colors[$variant->color] ?? $variant->color) : ($variant->color === 'آبی' ? 'Blue' : ucfirst($variant->color)),
                    'size'=>$variant->size,'model'=>$locale === 'fa' ? 'کلاسیک' : 'Classic',
                ]);
            }
            foreach (DB::table('product_images')->get() as $image) foreach (['fa','en'] as $locale) DB::table('content_translations')->insert([
                'status'=>'published','entity_type'=>'image','image_id'=>$image->id,'locale'=>$locale,
                'alt'=>$locale === 'fa' ? $image->alt : 'Demo product side image',
            ]);
        });
        $this->command?->info('Created 12 demo products and three demo designers.');
    }

    private function designers(): array
    {
        $designers = [];
        foreach ([
            DesignerAccess::APPROVED => ['آوا', 'نقش', 'Ava Naghsh'],
            DesignerAccess::PENDING => ['نیما', 'رنگ', 'Nima Rang'],
            DesignerAccess::DISABLED => ['رویا', 'طرح', 'Roya Tarh'],
        ] as $status => [$firstName, $lastName, $englishName]) {
            $designer = new User([
                'first_name' => $firstName, 'last_name' => $lastName, 'email' => "demo-designer-$status@example.test",
                'type' => User::TYPE_DESIGNER, 'is_active' => $status === DesignerAccess::APPROVED,
                'email_visible' => false, 'phone_visible' => false, 'password' => Hash::make(Str::password(24)),
            ]);
            $designer->forceFill(['designer_status' => $status, 'email_verified_at' => now()])->save();
            $designer->assignRole(User::TYPE_DESIGNER);
            $designers[$status] = $designer->id;
            foreach (['fa', 'en'] as $locale) {
                $designer->translations()->create([
                    'locale' => $locale, 'entity_type' => 'designer',
                    'name' => $locale === 'fa' ? "$firstName $lastName" : $englishName,
                    'slug' => ($locale === 'fa' ? 'طراح-نمایشی-' : 'demo-designer-').$designer->id,
                    'description' => $locale === 'fa' ? '<p>طراح نمونه برای نمایش کاتالوگ گردالو.</p>' : '<p>Demo designer for the Gerdalo catalog.</p>',
                    'status' => $status === DesignerAccess::PENDING ? 'draft' : 'published',
                ]);
            }
        }

        return $designers;
    }
}
