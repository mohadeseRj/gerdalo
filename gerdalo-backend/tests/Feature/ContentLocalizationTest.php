<?php
namespace Tests\Feature;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\RefreshDatabaseState;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;
use App\Models\ContentTranslation;
use App\Models\Language;
use Tests\TestCase;
class ContentLocalizationTest extends TestCase {
    use RefreshDatabase;

    /** MariaDB commits on schema changes, so these tests leave data behind: the next one migrates afresh. */
    private function rollBack(object $migration): void
    {
        $this->beforeApplicationDestroyed(static function () { RefreshDatabaseState::$migrated = false; });
        // Later tables point at the ones being dropped; only this migration is under test.
        Schema::withoutForeignKeyConstraints(fn () => $migration->down());
    }
    private function fixture(): array {
        $c=DB::table('catalog_categories')->insertGetId(['name'=>'Legacy category','slug'=>'category']);
        $m=DB::table('product_models')->insertGetId(['category_id'=>$c,'name'=>'Model','slug'=>'model']);
        $v=DB::table('catalog_variants')->insertGetId(['product_model_id'=>$m,'sku'=>'SKU','price_toman'=>101,'stock'=>4,'color'=>'Legacy blue','size'=>'M','model'=>'Classic']);
        $p=DB::table('products')->insertGetId(['name'=>'Legacy product','title'=>'Legacy title','description'=>'Legacy description','slug'=>'legacy','product_model_id'=>$m,'published_at'=>'2020-01-01']);
        $i=DB::table('product_images')->insertGetId(['product_id'=>$p,'url'=>'/image.webp','alt'=>'Legacy alt']);
        return compact('c','m','v','p','i');
    }
    private function translated(string $type,int $id,string $locale,array $fields): void {
        ContentTranslation::create(['entity_type'=>$type,$type.'_id'=>$id,'locale'=>$locale]+$fields+['status'=>'published']);
    }
    public function test_search_and_details_never_fall_back_to_another_language(): void {
        extract($this->fixture());
        $this->translated('product',$p,'fa',['name'=>'Default product','title'=>'Default title','description'=>'Default description','slug'=>'default']);
        $this->translated('product',$p,'en',['name'=>'English product','title'=>'English title','slug'=>'english']);
        $this->translated('category',$c,'en',['name'=>'English category','slug'=>'english-category','description'=>'Category description']);
        $this->translated('variant',$v,'en',['color'=>'Blue','size'=>'Medium','model'=>'Regular']);
        $this->translated('image',$i,'en',['alt'=>'English alt']);
        $this->getJson('/api/v1/products?locale=en&q=English')->assertOk()->assertJsonPath('data.0.name','English product')->assertJsonMissingPath('data.0.translation_fallback')->assertJsonPath('data.0.category_name','English category');
        $this->getJson('/api/v1/products/english?locale=en')->assertOk()->assertJsonMissingPath('description')->assertJsonPath('available_locales',['fa','en'])->assertJsonPath('variants.0.color','Blue')->assertJsonMissingPath('variants.0.translation_fallback')->assertJsonPath('images.0.alt','English alt');
        $this->getJson('/api/v1/products/default?locale=en')->assertNotFound();
        $this->getJson("/api/v1/products/$p/localized-slug?locale=en")->assertOk()->assertExactJson(['slug'=>'english']);
        $this->getJson('/api/v1/products/default?locale=fa')->assertOk()->assertJsonPath('name','Default product')->assertJsonMissingPath('translation_fallback');
        $this->getJson('/api/v1/products/english?locale=fa')->assertNotFound();
        $this->getJson('/api/v1/categories?locale=en')->assertJsonPath('data.0.name','English category')->assertJsonPath('data.0.description','Category description')->assertJsonMissingPath('data.0.translation_fallback');
        $this->getJson('/api/v1/products/default')->assertJsonPath('locale','fa');
        DB::table('content_translations')->where('entity_type','product')->where('locale','en')->delete();
        $this->getJson("/api/v1/products/$p/localized-slug?locale=en")->assertNotFound();
        $this->getJson('/api/v1/products/default?locale=en')->assertNotFound();
        $this->getJson('/api/v1/products?locale=en')->assertJsonPath('total', 0);
    }
    public function test_inactive_and_unknown_languages_are_rejected_and_not_listed(): void {
        $this->fixture(); Language::where('code','en')->update(['is_active'=>false]);
        $this->getJson('/api/v1/languages')->assertOk()->assertJsonCount(1)->assertJsonPath('0.code','fa');
        foreach (['en','xx',''] as $lang) foreach (['products','products/legacy','categories'] as $path) $this->getJson('/api/v1/'.$path.'?locale='.$lang)->assertNotFound();
        $this->getJson('/api/v1/products?locale[]=en')->assertNotFound();
    }
    public function test_default_language_is_protected_in_model_and_database(): void {
        foreach (['modelDisable','modelDelete','sqlDisable','sqlDelete'] as $action) {
            try {
                match ($action) {
                    'modelDisable'=>Language::findOrFail('fa')->update(['is_active'=>false]),
                    'modelDelete'=>Language::findOrFail('fa')->delete(),
                    'sqlDisable'=>DB::table('languages')->where('code','fa')->update(['is_active'=>false]),
                    'sqlDelete'=>DB::table('languages')->where('code','fa')->delete(),
                };
                $this->fail('Default language mutation accepted');
            } catch (\InvalidArgumentException|\Illuminate\Database\QueryException $e) { $this->assertNotEmpty($e->getMessage()); }
        }
        $this->assertTrue(Language::findOrFail('fa')->is_active);
        Language::makeDefault('en');
        $this->assertTrue(Language::findOrFail('en')->is_default);
        $this->assertFalse(Language::findOrFail('fa')->is_default);
        Language::where('code','fa')->update(['is_active'=>false]);
        $this->assertFalse(Language::findOrFail('fa')->is_active);
    }
    public function test_slugs_are_unique_per_language_and_requested_language_wins(): void {
        extract($this->fixture());
        $p2=DB::table('products')->insertGetId(['name'=>'Second','slug'=>'second','published_at'=>'2020-01-01']);
        $this->translated('product',$p,'fa',['slug'=>'shared','name'=>'First']);
        $this->translated('product',$p2,'en',['slug'=>'shared','name'=>'Second English']);
        $this->getJson('/api/v1/products/shared?locale=en')->assertJsonPath('id',$p2);
        $this->getJson('/api/v1/products/shared?locale=fa')->assertJsonPath('id',$p);
        $this->expectException(\Illuminate\Database\QueryException::class);
        $this->translated('product',$p,'en',['slug'=>'shared']);
    }
    public function test_orphans_and_multiple_owners_are_rejected_and_delete_cascades(): void {
        extract($this->fixture());
        foreach ([['entity_type'=>'product','product_id'=>999],['entity_type'=>'product','product_id'=>$p,'category_id'=>$c],['entity_type'=>'category','product_id'=>$p]] as $data) {
            try { ContentTranslation::create($data+['locale'=>'en']); $this->fail('Invalid owner accepted'); }
            catch (\Illuminate\Database\QueryException $e) { $this->assertNotEmpty($e->getMessage()); }
        }
        $this->translated('product',$p,'en',['name'=>'English']);
        DB::table('products')->where('id',$p)->delete();
        $this->assertDatabaseCount('content_translations',0);
    }
    public function test_expand_backfill_preserves_counts_and_every_original_value(): void {
        $migration=require base_path('Modules/Catalog/Databases/Migrations/2026_11_28_000002_content_languages.php');
        $this->rollBack($migration); $this->fixture();
        $tables=['products','catalog_categories','catalog_variants','product_images']; $before=[];
        foreach ($tables as $table) $before[$table]=DB::table($table)->get()->toArray();
        $migration->up();
        foreach ($tables as $table) $this->assertEquals($before[$table],DB::table($table)->get()->toArray());
        $this->assertDatabaseCount('content_translations',4);
        foreach (['product'=>['products',['name','title','description','slug']],'category'=>['catalog_categories',['name','slug']],'variant'=>['catalog_variants',['color','size','model']],'image'=>['product_images',['alt']]] as $type=>[$table,$fields]) {
            foreach ($before[$table] as $row) foreach ($fields as $field) $this->assertDatabaseHas('content_translations',['entity_type'=>$type,$type.'_id'=>$row->id,'locale'=>'fa',$field=>$row->$field]);
        }
    }

    public function test_publication_expansion_preserves_all_existing_rows_and_values(): void
    {
        extract($this->fixture());
        $migration = require base_path('Modules/Catalog/Databases/Migrations/2026_12_02_000001_translation_publication.php');
        $this->rollBack($migration);
        $rows = [];
        foreach (['product' => $p, 'category' => $c, 'variant' => $v, 'image' => $i] as $type => $id) {
            foreach (['fa', 'en'] as $lang) {
                $rows[] = ['entity_type' => $type, $type.'_id' => $id, 'locale' => $lang, 'name' => "$type-$lang"];
            }
        }
        foreach ($rows as $row) DB::table('content_translations')->insert($row);
        $before = DB::table('content_translations')->orderBy('id')->get()->toArray();
        $migration->up();
        $after = DB::table('content_translations')->orderBy('id')->get()->toArray();
        $this->assertCount(count($before), $after);
        foreach ($after as $i => $row) {
            $this->assertSame('published', $row->status);
            $this->assertNull($row->published_at);
            unset($row->status, $row->published_at);
            $this->assertEquals($before[$i], $row);
        }
    }

    public function test_visibility_matrix_matches_list_detail_and_related(): void
    {
        extract($this->fixture());
        $anchor = DB::table('products')->insertGetId(['name' => 'Anchor', 'slug' => 'anchor', 'published_at' => '2020-01-01']);
        foreach (['fa', 'en'] as $code) {
            $this->translated('product', $anchor, $code, ['name' => 'Anchor', 'slug' => 'anchor']);
            $this->translated('product', $p, $code, ['name' => $code, 'slug' => "item-$code"]);
        }
        DB::table('product_related')->insert(['product_id' => $anchor, 'related_product_id' => $p]);
        $translations = DB::table('content_translations')->where('product_id', $p);
        $product = DB::table('products')->where('id', $p);
        $past = '2020-01-01';
        $future = '2099-01-01';

        foreach (['published', 'draft', 'inactive'] as $overall) {
            foreach ([null, $past, $future] as $globalDate) {
                $product->update(['status' => $overall, 'published_at' => $globalDate]);
                foreach (['published', 'draft'] as $status) {
                    foreach ([null, $past, $future] as $localDate) {
                        (clone $translations)->where('locale', 'en')->update(['status' => $status, 'published_at' => $localDate]);
                        foreach ([true, false] as $active) {
                            Language::where('code', 'en')->update(['is_active' => $active]);
                            $visible = $overall === 'published' && $globalDate === $past
                                && $status === 'published' && $localDate !== $future;
                            $this->getJson('/api/v1/products?locale=en')->assertStatus($active ? 200 : 404)
                                ->when($active, fn ($response) => $response->assertJsonPath('total', $visible ? 2 : 1));
                            $this->getJson('/api/v1/products/item-en?locale=en')->assertStatus($visible && $active ? 200 : 404)
                                ->when($visible && $active, fn ($response) => $response->assertJsonPath('available_locales', ['fa', 'en']));
                            $this->getJson('/api/v1/products/anchor?locale=en')->assertStatus($active ? 200 : 404)
                                ->when($active, fn ($response) => $response->assertJsonCount($visible ? 1 : 0, 'related'));
                        }
                    }
                }
            }
        }
        Language::where('code', 'en')->update(['is_active' => true]);
        $product->update(['status' => 'published', 'published_at' => $past]);
        foreach ([[true, false], [false, true], [false, false], [true, true]] as [$fa, $en]) {
            $available = [];
            foreach (['fa' => $fa, 'en' => $en] as $code => $published) {
                (clone $translations)->where('locale', $code)->update(['status' => $published ? 'published' : 'draft', 'published_at' => null]);
                if ($published) $available[] = $code;
            }
            foreach (['fa' => $fa, 'en' => $en] as $code => $published) {
                $detail = $this->getJson("/api/v1/products/item-$code?locale=$code")->assertStatus($published ? 200 : 404);
                if ($published) $detail->assertJsonPath('available_locales', $available);
                $this->getJson("/api/v1/products/anchor?locale=$code")->assertJsonCount($published ? 1 : 0, 'related');
                $this->getJson("/api/v1/products?locale=$code")->assertJsonPath('total', $published ? 2 : 1);
            }
        }
    }

    public function test_category_visibility_filters_label_and_listing_without_hiding_product(): void
    {
        extract($this->fixture());
        $this->translated('product', $p, 'en', ['name' => 'English', 'slug' => 'english']);
        $this->translated('category', $c, 'fa', ['name' => 'Persian', 'slug' => 'persian']);
        $this->translated('category', $c, 'en', ['name' => 'English', 'slug' => 'english', 'status' => 'draft']);
        $categoryTranslation = DB::table('content_translations')->where('category_id', $c)->where('locale', 'en');
        foreach ([['status' => 'draft'], ['status' => 'published', 'published_at' => '2099-01-01']] as $state) {
            $categoryTranslation->update($state);
            $this->getJson('/api/v1/categories?locale=en')->assertJsonPath('total', 0);
            $this->getJson('/api/v1/categories/english?locale=en')->assertNotFound();
            $this->getJson("/api/v1/products?locale=en&category_id=$c")->assertJsonPath('total', 0);
            $this->getJson('/api/v1/products/english?locale=en')->assertOk()->assertJsonPath('category_name', null);
        }
        $categoryTranslation->update(['published_at' => null]);
        $this->getJson('/api/v1/categories/english?locale=en')->assertJsonPath('available_locales', ['fa', 'en']);
        $this->getJson("/api/v1/products?locale=en&category_id=$c")->assertJsonPath('total', 1);
        Language::where('code', 'en')->update(['is_active' => false]);
        $this->getJson('/api/v1/categories/persian?locale=fa')->assertJsonPath('available_locales', ['fa']);
        $this->getJson('/api/v1/categories/english?locale=en')->assertNotFound();
        Language::where('code', 'en')->update(['is_active' => true]);
        $this->getJson('/api/v1/categories/english?locale=en')->assertJsonPath('available_locales', ['fa', 'en']);
        DB::table('catalog_categories')->where('id', $c)->update(['published_at' => '2099-01-01']);
        $this->getJson('/api/v1/categories/english?locale=en')->assertNotFound();
        $this->getJson('/api/v1/products/english?locale=en')->assertOk()->assertJsonPath('category_name', null);
    }
    public function test_translation_query_count_is_bounded_for_all_public_endpoints(): void {
        extract($this->fixture()); $counts=[];
        foreach (['fa', 'en'] as $lang) $this->translated('product', $p, $lang, ['slug' => 'legacy', 'name' => $lang]);
        foreach (['fa', 'en'] as $lang) $this->translated('category', $c, $lang, ['slug' => 'category', 'name' => $lang]);
        foreach ([1,30] as $size) {
            for ($n=1;$n<=$size;$n++) {
                $id=DB::table('products')->insertGetId(['name'=>'Product','slug'=>'p'.$size.'-'.$n,'published_at'=>'2020-01-01','product_model_id'=>$m]);
                foreach (['fa','en'] as $lang) $this->translated('product',$id,$lang,['name'=>$lang.' product','slug'=>$lang.'-'.$size.'-'.$n]);
            }
            foreach (['fa','en'] as $lang) foreach (['products','products/legacy','categories','categories/category'] as $path) {
                DB::enableQueryLog(); DB::flushQueryLog();
                $this->getJson('/api/v1/'.$path.'?locale='.$lang)->assertOk();
                $count=count(DB::getQueryLog()); DB::disableQueryLog();
                if ($size===1) $counts[$lang.$path]=$count; else $this->assertSame($counts[$lang.$path],$count);
                $expected = match ($path) {
                    'products/legacy' => 10,
                    'products' => 4,
                    default => 3,
                };
                $this->assertSame($expected, $count);
            }
        }
    }
}
