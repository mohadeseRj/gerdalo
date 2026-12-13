<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Media\Models\Media;
use Modules\Website\Blog\Models\Blog;
use Modules\Website\Blog\Models\BlogCategory;
use Modules\Website\Blog\Models\Faq;
use Modules\Website\Blog\Support\BlogContent;
use Modules\Website\Blog\Support\BlogRedirect;
use Modules\Website\SEO\Models\SeoOverride;
use RuntimeException;

class DemoBlogSeeder extends Seeder
{
    public function run(): void
    {
        if (!app()->environment('local')) {
            throw new RuntimeException('DemoBlogSeeder is allowed only in local.');
        }
        $connection = DB::connection();
        $driver = $connection->getDriverName();
        if ($driver !== 'sqlite' && ($driver !== 'mysql' ||
            !in_array($connection->getConfig('host'), ['localhost', '127.0.0.1', '::1'], true))) {
            throw new RuntimeException('DemoBlogSeeder requires SQLite or MySQL on loopback.');
        }

        $photo = $this->sampleImage();
        DB::transaction(function () use ($photo) {
            $guides = BlogCategory::firstOrCreate(['slug' => 'demo-blog-guides'], ['name' => 'راهنمای نمونه']);
            $stories = BlogCategory::firstOrCreate(['slug' => 'demo-blog-stories'], ['name' => 'Sample stories']);
            $image = htmlspecialchars($photo->url, ENT_QUOTES, 'UTF-8');
            $persian = '<h2>مواد و وسایل نمونه</h2><p>برای مشاهدهٔ چیدمان مقاله از این متن نمونه استفاده کنید.</p>'
                .'<h4>نمونهٔ جدول</h4><table><tr><th>گزینه</th><th>شرح نمونه</th></tr><tr><td>یک</td><td>متن نمایشی</td></tr></table>'
                .'<h2>مواد و وسایل نمونه</h2><img src="'.$image.'" alt="تصویر نمونهٔ مقاله">';
            $english = '<h2>Sample materials</h2><p>This sample shows how article content appears.</p>'
                .'<h3>Sample photo</h3><img src="'.$image.'" alt="Sample blog photo">';

            $guide = $this->article('demo-blog-farsi-guide', 'نمونه: راهنمای انتخاب هدیه', 'fa', $guides, $photo, $persian);
            $englishGuide = $this->article('demo-blog-english-guide', 'Sample: Gift ideas', 'en', $stories, $photo, $english);
            $noindex = $this->article('demo-blog-noindex', 'نمونه: محصول پیش‌نویس', 'fa', $guides, $photo, $persian);
            $this->article('demo-blog-draft', 'نمونه: مقالهٔ پیش‌نویس', 'fa', $guides, $photo, $persian, false);
            $removed = $this->article('demo-blog-removed', 'نمونه: مقالهٔ حذف‌شده', 'fa', $guides, $photo, $persian);
            if (!$removed->trashed()) {
                BlogRedirect::write(BlogRedirect::path($removed), BlogRedirect::path($guide), 308, 'redirect_to');
                $removed->delete();
            }

            foreach ([[$guide, 'این مطلب واقعی است؟', 'این متن نمونه است.'], [$englishGuide, 'Is this a real article?', 'This is sample content.']] as [$article, $question, $answer]) {
                Faq::firstOrCreate(['type' => 'blog', 'entity_id' => $article->id, 'title' => $question], [
                    'body' => $answer, 'is_active' => true, 'sort_order' => 1,
                ]);
            }
            SeoOverride::firstOrCreate(['entity_type' => SeoOverride::ENTITY_BLOG_POST, 'entity_id' => $noindex->id], [
                'is_indexable' => false, 'og_title' => 'نمونه: پیش‌نمایش مقاله',
            ]);
            $publishedProduct = $this->product('demo-blog-product', 'published', $photo->url);
            $draftProduct = $this->product('demo-blog-product-draft', 'draft', $photo->url);
            $guide->products()->syncWithoutDetaching([$publishedProduct => ['position' => 0]]);
            $englishGuide->products()->syncWithoutDetaching([$publishedProduct => ['position' => 0]]);
            $noindex->products()->syncWithoutDetaching([$draftProduct => ['position' => 0]]);
        });
    }

    private function article(string $slug, string $title, string $locale, BlogCategory $category, Media $photo, string $body, bool $publish = true): Blog
    {
        return Blog::withTrashed()->firstOrCreate(['slug' => $slug], [
            'title' => $title, 'summary' => $locale === 'fa' ? 'خلاصهٔ مقالهٔ نمونه برای محیط محلی.' : 'Sample article for local preview.',
            'locale' => $locale, 'blog_category_id' => $category->id, 'photo_id' => $photo->id,
            'published_at' => $publish ? now()->subDay() : null, 'body' => BlogContent::render($body)['html'],
        ]);
    }

    private function product(string $slug, string $status, string $image): int
    {
        $product = DB::table('products')->where('slug', $slug)->value('id');
        if ($product !== null) {
            return (int) $product;
        }
        $category = DB::table('catalog_categories')->insertGetId(['name' => 'محصولات نمونهٔ بلاگ', 'slug' => $slug]);
        $model = DB::table('product_models')->insertGetId(['category_id' => $category, 'name' => 'Sample mug', 'slug' => $slug]);
        DB::table('catalog_variants')->insert(['product_model_id' => $model, 'sku' => $slug, 'price_toman' => 100000, 'stock' => 0]);
        $product = DB::table('products')->insertGetId([
            'product_model_id' => $model, 'name' => 'ماگ نمونه', 'slug' => $slug,
            'main_image_url' => $image, 'status' => $status, 'published_at' => $status === 'published' ? now()->subDay() : null,
        ]);
        foreach (['fa' => 'ماگ نمونه', 'en' => 'Sample mug'] as $locale => $name) {
            DB::table('content_translations')->insert([
                'entity_type' => 'product', 'product_id' => $product, 'locale' => $locale,
                'name' => $name, 'slug' => $slug, 'status' => $status,
            ]);
        }

        return $product;
    }

    private function sampleImage(): Media
    {
        $path = 'demo/blog/sample-blog.png';
        $disk = Storage::disk('public');
        if (!$disk->exists($path)) {
            $image = imagecreatetruecolor(640, 360);
            $cream = imagecolorallocate($image, 252, 241, 217);
            $green = imagecolorallocate($image, 31, 77, 66);
            $orange = imagecolorallocate($image, 229, 111, 58);
            imagefill($image, 0, 0, $cream);
            imagefilledellipse($image, 435, 152, 238, 238, $orange);
            imagefilledrectangle($image, 100, 110, 340, 255, $green);
            imagestring($image, 5, 154, 174, 'SAMPLE / DEMO', $cream);
            ob_start();
            imagepng($image);
            $png = ob_get_clean();
            if (!$disk->put($path, $png)) {
                throw new RuntimeException('Could not write the sample blog image.');
            }
        }

        return Media::firstOrCreate(['disk' => 'public', 'path' => $path], [
            'filename' => basename($path), 'original_filename' => basename($path),
            'mime_type' => 'image/png', 'type' => Media::TYPE_IMAGE, 'size' => $disk->size($path),
            'width' => 640, 'height' => 360, 'is_private' => false, 'alt_text' => 'Sample blog image',
        ]);
    }
}
