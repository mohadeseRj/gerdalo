<?php
namespace Tests\Feature;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use App\Models\ContentTranslation;
use App\Models\Language;
use Tests\TestCase;
class ContentLocalizationTest extends TestCase {
    use RefreshDatabase;
    private function fixture(): array {
        $c=DB::table('catalog_categories')->insertGetId(['name'=>'Legacy category','slug'=>'category']);
        $m=DB::table('product_models')->insertGetId(['category_id'=>$c,'name'=>'Model','slug'=>'model']);
        $v=DB::table('catalog_variants')->insertGetId(['product_model_id'=>$m,'sku'=>'SKU','price_toman'=>101,'stock'=>4,'color'=>'Legacy blue','size'=>'M','model'=>'Classic']);
        $p=DB::table('products')->insertGetId(['name'=>'Legacy product','title'=>'Legacy title','description'=>'Legacy description','slug'=>'legacy','product_model_id'=>$m,'published_at'=>'2020-01-01']);
        $i=DB::table('product_images')->insertGetId(['product_id'=>$p,'url'=>'/image.webp','alt'=>'Legacy alt']);
        return compact('c','m','v','p','i');
    }
    private function translated(string $type,int $id,string $locale,array $fields): void {
        ContentTranslation::create(['entity_type'=>$type,$type.'_id'=>$id,'locale'=>$locale]+$fields);
    }
    public function test_languages_partial_fields_search_and_slug_fallback(): void {
        extract($this->fixture());
        $this->translated('product',$p,'fa',['name'=>'Default product','title'=>'Default title','description'=>'Default description','slug'=>'default']);
        $this->translated('product',$p,'en',['name'=>'English product','title'=>'English title','slug'=>'english']);
        $this->translated('category',$c,'en',['name'=>'English category','slug'=>'english-category','description'=>'Category description']);
        $this->translated('variant',$v,'en',['color'=>'Blue','size'=>'Medium','model'=>'Regular']);
        $this->translated('image',$i,'en',['alt'=>'English alt']);
        $this->getJson('/api/v1/products?locale=en&q=English')->assertOk()->assertJsonPath('data.0.name','English product')->assertJsonPath('data.0.translation_fallback',true)->assertJsonPath('data.0.category_name','English category');
        $this->getJson('/api/v1/products/english?locale=en')->assertOk()->assertJsonPath('description','Default description')->assertJsonPath('variants.0.color','Blue')->assertJsonPath('variants.0.translation_fallback',false)->assertJsonPath('images.0.alt','English alt');
        $this->getJson('/api/v1/products/default?locale=en')->assertOk()->assertJsonPath('slug','english');
        $this->getJson('/api/v1/products/default?locale=fa')->assertOk()->assertJsonPath('name','Default product')->assertJsonPath('translation_fallback',false);
        $this->getJson('/api/v1/products/english?locale=fa')->assertNotFound();
        $this->getJson('/api/v1/categories?locale=en')->assertJsonPath('data.0.name','English category')->assertJsonPath('data.0.description','Category description')->assertJsonPath('data.0.translation_fallback',false);
        $this->getJson('/api/v1/products/default')->assertJsonPath('locale','fa');
        DB::table('content_translations')->where('entity_type','product')->where('locale','en')->delete();
        $this->getJson('/api/v1/products/default?locale=en')->assertJsonPath('name','Default product')->assertJsonPath('translation_fallback',true);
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
        $migration->down(); $this->fixture();
        $tables=['products','catalog_categories','catalog_variants','product_images']; $before=[];
        foreach ($tables as $table) $before[$table]=DB::table($table)->get()->toArray();
        $migration->up();
        foreach ($tables as $table) $this->assertEquals($before[$table],DB::table($table)->get()->toArray());
        $this->assertDatabaseCount('content_translations',4);
        foreach (['product'=>['products',['name','title','description','slug']],'category'=>['catalog_categories',['name','slug']],'variant'=>['catalog_variants',['color','size','model']],'image'=>['product_images',['alt']]] as $type=>[$table,$fields]) {
            foreach ($before[$table] as $row) foreach ($fields as $field) $this->assertDatabaseHas('content_translations',['entity_type'=>$type,$type.'_id'=>$row->id,'locale'=>'fa',$field=>$row->$field]);
        }
    }
    public function test_translation_query_count_is_bounded_for_all_public_endpoints(): void {
        extract($this->fixture()); $counts=[];
        foreach ([1,30] as $size) {
            for ($n=1;$n<=$size;$n++) {
                $id=DB::table('products')->insertGetId(['name'=>'Product','slug'=>'p'.$size.'-'.$n,'published_at'=>'2020-01-01','product_model_id'=>$m]);
                foreach (['fa','en'] as $lang) $this->translated('product',$id,$lang,['name'=>$lang.' product','slug'=>$lang.'-'.$size.'-'.$n]);
            }
            foreach (['fa','en'] as $lang) foreach (['products','products/legacy','categories'] as $path) {
                DB::enableQueryLog(); DB::flushQueryLog();
                $this->getJson('/api/v1/'.$path.'?locale='.$lang)->assertOk();
                $count=count(DB::getQueryLog()); DB::disableQueryLog();
                if ($size===1) $counts[$lang.$path]=$count; else $this->assertSame($counts[$lang.$path],$count);
                $this->assertSame($path==='products/legacy'?6:3,$count);
            }
        }
    }
}
