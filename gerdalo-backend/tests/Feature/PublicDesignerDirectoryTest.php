<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Product;
use Modules\Media\Models\Media;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Tests\TestCase;

final class PublicDesignerDirectoryTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/v1/designers';

    public function test_visibility_whitelist_translations_and_displayable_product_totals(): void
    {
        $main = $this->designer('main', 'Alpha');
        $main->update(['phone' => '09123456789', 'avatar_id' => $this->avatar()->id]);
        $main->translations()->where('locale', 'fa')->firstOrFail()->update([
            'description' => '<p>Hello <b>safe</b></p><p>there &amp; welcome</p><script>hidden</script><p>'.str_repeat('long ', 45).'</p>',
        ]);
        $main->translations()->create(['entity_type' => 'designer', 'locale' => 'en', 'slug' => 'alpha-en', 'name' => 'Alpha EN', 'status' => 'published']);
        $this->product($main, 'both', ['fa', 'en']);
        $this->product($main, 'fa-only');
        $this->product($main, 'draft', fields: ['status' => 'draft']);
        $this->product($main, 'hidden', fields: ['is_visible' => false]);
        $this->product($main, 'review', fields: ['review_status' => 'pending_review']);
        $this->product($main, 'future', fields: ['published_at' => now()->addDay()]);
        $this->product($main, 'untranslated', []);

        $disabled = $this->designer('disabled', 'Disabled', DesignerAccess::DISABLED);
        $this->product($disabled, 'disabled-visible');
        $second = $this->designer('second', 'Second');
        $this->product($second, 'second-visible');
        $inactive = $this->designer('inactive', 'Inactive');
        $this->product($inactive, 'inactive-visible');
        $inactive->update(['is_active' => false]);
        DB::table('catalog_sales')->insert(['type' => 'designer', 'item_id' => $main->id, 'units' => 4]);
        foreach ([DesignerAccess::PENDING, DesignerAccess::REJECTED] as $status) {
            $this->product($this->designer($status, $status, $status), "$status-product");
        }
        $this->designer('no-products', 'No Products');
        $blank = $this->designer('blank', ' ');
        $this->product($blank, 'blank-product');
        $draft = $this->designer('draft-name', 'Draft Name');
        $draft->translations()->firstOrFail()->update(['status' => 'draft']);
        $this->product($draft, 'draft-name-product');

        $fa = $this->getJson(self::API.'?locale=fa&sort=popular')->assertOk()->assertJsonPath('total', 2)
            ->assertJsonPath('data.0.slug', 'main')->assertJsonPath('data.0.products_count', 2)
            ->assertJsonPath('data.0.avatar_url', config('app.media_url', config('app.url')).'/storage/avatars/directory.webp')
            ->assertJsonPath('data.1.slug', 'second')->assertJsonPath('data.1.avatar_url', null)
            ->assertJsonPath('data.1.products_count', 1);
        foreach ($fa->json('data') as $card) {
            $this->assertSame(['slug', 'name', 'avatar_url', 'specialties', 'designs_count', 'products_count', 'samples'], array_keys($card));
        }
        $this->assertDoesNotMatchRegularExpression('/hidden|09123456789|@example\.test|units|sold/', $fa->getContent());
        $this->getJson(self::API.'/disabled?locale=fa')->assertNotFound();
        $this->getJson(self::API.'/inactive?locale=fa')->assertNotFound();
        // The page without published work is reached by its link only and is not indexed (F-442).
        $this->getJson(self::API.'/no-products?locale=fa')->assertOk()->assertJsonPath('data.seo.indexable', false)
            ->assertJsonPath('data.totals.products', 0);
        $this->getJson('/api/v1/designers-sitemap?locale=fa')->assertOk()->assertJsonPath('data', ['main', 'second']);
        $this->getJson(self::API.'?locale=en')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.slug', 'alpha-en')->assertJsonPath('data.0.products_count', 1);

        DB::table('languages')->where('code', 'en')->update(['is_active' => false]);
        $this->getJson(self::API.'?locale=en')->assertNotFound();
        $this->getJson(self::API.'?locale=xx')->assertNotFound();
    }

    public function test_sort_search_and_validation(): void
    {
        $a = $this->designer('old', 'الف');
        $b = $this->designer('new', 'كيانا   نيك');
        $this->product($a, 'one');
        $this->product($a, 'two');
        $this->product($b, 'three', fields: ['published_at' => now()->subHour()]);
        DB::table('catalog_sales')->insert(['type' => 'designer', 'item_id' => $a->id, 'units' => 2]);
        $a->forceFill(['artist_specialties' => ['calligraphy', 'logo', 'pattern']])->save();
        $b->forceFill(['artist_specialties' => ['character']])->save();
        // Only fields a listed designer has are offered; several of them widen the result (F-433).
        $this->getJson(self::API)->assertOk()->assertJsonPath('specialties', ['logo', 'character', 'pattern', 'calligraphy']);
        $this->getJson(self::API.'?specialty=calligraphy')->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.slug', 'old')->assertJsonPath('data.0.specialties', ['calligraphy', 'logo']);
        $this->getJson(self::API.'?specialty=calligraphy,character')->assertOk()->assertJsonPath('total', 2);
        $this->getJson(self::API.'?specialty=illustration')->assertOk()->assertJsonPath('total', 0);
        $this->getJson(self::API)->assertOk()->assertJsonPath('data.0.slug', 'new');
        $this->getJson(self::API.'?sort=popular')->assertOk()->assertJsonPath('data.0.slug', 'old');
        $this->getJson(self::API.'?sort=alphabetical')->assertOk()->assertJsonPath('data.0.slug', 'old');
        $this->getJson(self::API.'?'.http_build_query(['q' => "  کیانا\u{200c}نیک  "]))
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.slug', 'new');
        foreach (['%', '_', '!', "' OR 1=1"] as $query) {
            $this->getJson(self::API.'?'.http_build_query(['q' => $query]))->assertOk()->assertJsonPath('total', 0);
        }
        $this->getJson(self::API.'?sort=invalid&page=0&q='.str_repeat('x', 101))
            ->assertUnprocessable()->assertJsonValidationErrors(['sort', 'page', 'q']);
    }

    public function test_directory_paginates_with_the_same_queries_at_each_size(): void
    {
        $avatar = $this->avatar();
        foreach (range(1, 240) as $number) {
            $owner = $this->designer("person-$number", "Person $number");
            if ($number % 2 === 0) {
                $owner->update(['avatar_id' => $avatar->id]);
            }
            $this->product($owner, "product-$number");
            if (in_array($number, [1, 24, 240], true)) {
                Cache::flush();
                DB::enableQueryLog();
                DB::flushQueryLog();
                $this->getJson(self::API)->assertOk()->assertJsonPath('total', $number)->assertJsonCount(min($number, 24), 'data');
                $queries = DB::getQueryLog();
                DB::disableQueryLog();
                $this->assertCount(6, $queries, "Designer count $number");
            }
        }
        $this->getJson(self::API.'?page=2')->assertOk()->assertJsonPath('current_page', 2)
            ->assertJsonPath('last_page', 10)->assertJsonPath('per_page', 24)->assertJsonPath('data.0.slug', 'person-216');
    }

    public function test_browse_cache_hits_then_invalidates_on_committed_edits(): void
    {
        $owner = $this->designer('owner', 'Before');
        $product = $this->product($owner, 'visible');
        $this->getJson(self::API)->assertOk()->assertJsonPath('data.0.name', 'Before');
        DB::enableQueryLog();
        DB::flushQueryLog();
        $this->getJson(self::API)->assertOk()->assertJsonPath('total', 1);
        $this->assertCount(1, DB::getQueryLog());
        DB::disableQueryLog();

        DB::transaction(fn () => $owner->translations()->firstOrFail()->update(['name' => 'After']));
        $this->getJson(self::API)->assertOk()->assertJsonPath('data.0.name', 'After');
        DB::transaction(fn () => $product->update(['status' => 'draft']));
        $this->getJson(self::API)->assertOk()->assertJsonPath('total', 0);
        $product->update(['status' => 'published']);
        $this->getJson(self::API)->assertOk()->assertJsonPath('total', 1);
        $owner->forceFill(['designer_status' => DesignerAccess::REJECTED])->save();
        $this->getJson(self::API)->assertOk()->assertJsonPath('total', 0);
    }

    private function designer(string $slug, string $name, string $status = DesignerAccess::APPROVED): User
    {
        $user = new User(['first_name' => 'Fixture', 'last_name' => 'Designer', 'email' => "$slug@example.test",
            'password' => 'unused', 'type' => User::TYPE_DESIGNER, 'is_active' => $status === DesignerAccess::APPROVED]);
        $user->forceFill(['designer_status' => $status])->save();
        $user->translations()->create(['entity_type' => 'designer', 'locale' => 'fa', 'name' => $name, 'slug' => $slug, 'status' => 'published']);

        return $user;
    }

    private function product(User $owner, string $slug, array $locales = ['fa'], array $fields = []): Product
    {
        $product = Product::create($fields + ['designer_id' => $owner->id, 'slug' => $slug, 'name' => 'Product',
            'status' => 'published', 'is_visible' => true, 'published_at' => now()->subDay()]);
        foreach ($locales as $locale) {
            $product->translations()->create(['entity_type' => 'product', 'locale' => $locale, 'name' => 'Product', 'slug' => $slug, 'status' => 'published']);
        }

        return $product;
    }

    private function avatar(): Media
    {
        return Media::create(['filename' => 'directory.webp', 'original_filename' => 'directory.webp',
            'disk' => 'public', 'path' => 'avatars/directory.webp', 'mime_type' => 'image/webp',
            'type' => 'image', 'size' => 80, 'is_private' => false]);
    }
}
