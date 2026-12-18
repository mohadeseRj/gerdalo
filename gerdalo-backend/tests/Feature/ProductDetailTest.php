<?php
namespace Tests\Feature;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;
class ProductDetailTest extends TestCase {
    use RefreshDatabase;
    use \Tests\PublishesCatalogFixtures;
    private function setupProduct(): int {
        $c = DB::table('catalog_categories')->insertGetId(['name'=>'Clothing','slug'=>'clothing']);
        $m = DB::table('product_models')->insertGetId(['name'=>'Shirt','slug'=>'shirt','category_id'=>$c]);
        DB::table('catalog_variants')->insert(['product_model_id'=>$m,'sku'=>'A','price_toman'=>101,'stock'=>6,'color'=>'red','size'=>'M','model'=>'classic']);
        $id = DB::table('products')->insertGetId(['name'=>'Shirt','title'=>'Title','slug'=>'shirt','product_model_id'=>$m,'published_at'=>'2020-01-01','discount_percent'=>50,'description'=>'Description','main_image_url'=>'/main.webp']);
        $this->publishProductFixture($id);
        return $id;
    }
    public function test_detail_and_listing_share_prices_and_availability(): void {
        $id=$this->setupProduct();
        DB::table('product_images')->insert([['product_id'=>$id,'url'=>'/last.webp','position'=>2],['product_id'=>$id,'url'=>'/first.webp','position'=>1]]);
        $this->getJson('/api/v1/products/shirt')->assertOk()->assertJsonPath('title','Title')->assertJsonPath('description','Description')
            ->assertJsonPath('images.0.url','/main.webp')->assertJsonPath('images.1.url','/first.webp')
            ->assertJsonPath('variants.0.unit_price',50)->assertJsonPath('variants.0.sku','A')->assertJsonPath('variants.0.is_purchasable',true)->assertJsonPath('is_purchasable',true);
        foreach ([['stock'=>0],['stock'=>6,'is_active'=>false]] as $state) {
            DB::table('catalog_variants')->update($state);
            $this->getJson('/api/v1/products/shirt')->assertOk()->assertJsonPath('variants.0.is_purchasable',false)->assertJsonPath('is_purchasable',false);
            $this->getJson('/api/v1/products')->assertJsonPath('data.0.is_purchasable',false);
        }
    }
    public function test_all_nonpublic_states_are_hidden_on_both_routes(): void {
        $this->setupProduct();
        foreach ([['status'=>'draft'],['published_at'=>null],['published_at'=>'2099-01-01'],['is_visible'=>false],['discount_percent'=>101]] as $state) {
            DB::table('products')->update(array_merge(['status'=>'published','published_at'=>'2020-01-01','is_visible'=>true,'discount_percent'=>0],$state));
            $this->getJson('/api/v1/products/shirt')->assertNotFound();
            $this->getJson('/api/v1/products')->assertJsonPath('total',0);
        }
        $this->getJson('/api/v1/products/missing')->assertNotFound();
    }

    public function test_detail_returns_safe_formatted_description_from_existing_data(): void
    {
        $id = $this->setupProduct();
        DB::table('content_translations')->where('product_id', $id)->update([
            'description' => '<p style="color: red">لباس <strong>خیلی زیبا</strong></p>'
                .'<p><a href="/products/?a=1&amp;b=2">فهرست</a><a href="file:///example">نمونه</a></p>'
                .'<style>p { color: red }</style>',
        ]);

        $this->getJson('/api/v1/products/shirt')->assertOk()->assertJsonPath('description',
            '<p>لباس <strong>خیلی زیبا</strong></p>'
                .'<p><a href="/products/?a=1&amp;b=2" rel="noopener noreferrer">فهرست</a>'
                .'<a rel="noopener noreferrer">نمونه</a></p>');
    }
    public function test_related_fallback_manual_visibility_and_constant_queries(): void {
        $id=$this->setupProduct(); $counts=[];
        $modelId = DB::table('products')->where('id', $id)->value('product_model_id');
        foreach ([1,30] as $size) {
            foreach (range(1,$size) as $i) {
                DB::table('catalog_variants')->insertOrIgnore(['product_model_id'=>$modelId,'sku'=>'V'.$i,'price_toman'=>200,'stock'=>2]);
                DB::table('products')->insertOrIgnore(['name'=>'Related','slug'=>'related'.$i,'product_model_id'=>$modelId,'published_at'=>'2021-01-01']);
                $relatedId = DB::table('products')->where('slug', 'related'.$i)->value('id');
                $this->publishProductFixture($relatedId);
                DB::table('product_images')->insert(['product_id'=>$id,'url'=>'/image.webp','position'=>$i]);
            }
            DB::enableQueryLog(); DB::flushQueryLog();
            $response=$this->getJson('/api/v1/products/shirt')->assertOk();
            $counts[]=count(DB::getQueryLog()); DB::disableQueryLog();
            $this->assertNotContains($id,array_column($response->json('related'),'id'));
        }
        // Related cards load their colors in one query regardless of the catalog size.
        $this->assertSame([10,10],$counts);
        $related=DB::table('products')->where('slug','related1')->value('id');
        DB::table('product_related')->insert(['product_id'=>$id,'related_product_id'=>$related]);
        $this->getJson('/api/v1/products/shirt')->assertJsonCount(1,'related')->assertJsonPath('related.0.slug','related1');
        DB::table('products')->where('id',$related)->update(['status'=>'draft']);
        $this->getJson('/api/v1/products/shirt')->assertJsonCount(0,'related');
    }
}
