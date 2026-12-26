<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\Category;
use Modules\Users\Models\User;
use Tests\TestCase;

class CatalogAdminProductTest extends TestCase
{
    use RefreshDatabase;

    private function admin(array $permissions=['catalog.products.view','catalog.products.create','catalog.products.update']):User
    {
        $this->seed(\Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder::class);
        $user=User::create(['identifier'=>uniqid('product-admin-'),'email'=>uniqid().'@example.test','first_name'=>'Catalog','last_name'=>'Admin','password'=>bcrypt('test'),'type'=>'admin','user_type'=>'Admin','is_active'=>true]);
        $user->givePermissionTo($permissions);$this->actingAs($user,'api');return $user;
    }

    private function category():Category
    {
        $category=Category::create(['name'=>'پوشاک','slug'=>'clothing','is_active'=>true,'position'=>1]);
        DB::table('content_translations')->insert([['entity_type'=>'category','category_id'=>$category->id,'locale'=>'fa','name'=>'پوشاک','slug'=>'لباس'],['entity_type'=>'category','category_id'=>$category->id,'locale'=>'en','name'=>'Clothing','slug'=>'clothing']]);return $category;
    }

    private function payload(int $categoryId,string $faSlug='تی-شرت',string $enSlug='t-shirt'):array
    {
        return ['category_id'=>$categoryId,'base_price_toman'=>250000,'discount_percent'=>10,'status'=>'published','published_at'=>'2026-01-01 10:00:00','translations'=>[
            'fa'=>['title'=>'تی‌شرت','slug'=>$faSlug,'description'=>'<p>نرم <span>و خوب</span></p>'],
            'en'=>['title'=>'T-shirt','slug'=>$enSlug,'description'=>'<p><strong>Soft</strong></p>'],
        ]];
    }

    public function test_bilingual_crud_filters_sanitization_and_optimistic_lock():void
    {
        $this->admin();$category=$this->category();$payload=$this->payload($category->id);
        $created=$this->postJson('/api/v1/admin/catalog/products',$payload)->assertCreated()->assertJsonPath('translations.en.title','T-shirt')->assertJsonPath('version',1);
        $id=$created->json('id');$this->assertDatabaseHas('products',['id'=>$id,'base_price_toman'=>250000,'status'=>'published']);
        $this->assertSame('<p>نرم و خوب</p>',DB::table('content_translations')->where('product_id',$id)->where('locale','fa')->value('description'));
        $this->getJson('/api/v1/admin/catalog/products?search=T-shirt&status=published&category_id='.$category->id)->assertOk()->assertJsonPath('products.total',1)->assertJsonPath('products.data.0.translations.fa.title','تی‌شرت');
        $update=array_merge($payload,['version'=>1,'status'=>'draft','published_at'=>null,'base_price_toman'=>300000]);
        $this->putJson('/api/v1/admin/catalog/products/'.$id,$update)->assertOk()->assertJsonPath('version',2)->assertJsonPath('status','draft');
        $this->putJson('/api/v1/admin/catalog/products/'.$id,$update)->assertStatus(409);
        $this->postJson('/api/v1/admin/catalog/products',$payload)->assertStatus(422)->assertJsonValidationErrors(['translations.fa.slug','translations.en.slug']);
        $unsafe=$this->payload($category->id,'unsafe','unsafe');$unsafe['translations']['en']['description']='<script>alert(1)</script>';
        $this->postJson('/api/v1/admin/catalog/products',$unsafe)->assertStatus(422)->assertJsonValidationErrors(['translations.en.description']);
        $bad=$this->payload($category->id,'float','float');$bad['base_price_toman']=1.2;
        $this->postJson('/api/v1/admin/catalog/products',$bad)->assertStatus(422)->assertJsonValidationErrors(['base_price_toman']);
    }

    public function test_normalized_name_and_slug_redirects_in_both_languages(): void
    {
        $this->admin();
        $url = '/api/v1/admin/catalog/products';
        $data = $this->payload($this->category()->id);
        $data['base_price_toman'] = '۲۵۰ ۰۰۰';
        $data['discount_percent'] = '١٠';
        $data['translations']['fa']['title'] = 'يك   طرح ۱۲';
        $data['translations']['fa']['slug'] = 'طرح ۱۲';
        $item = $this->postJson($url, $data)->assertCreated()->assertJsonPath('translations.fa.name', 'یک طرح 12');
        $id = $item->json('id');
        $data['version'] = $item->json('version');
        $data['translations']['fa']['slug'] = 'طرح-جدید';
        $data['translations']['en']['slug'] = 'new-shirt';
        $this->putJson("$url/$id", $data)->assertOk();
        $this->assertDatabaseHas('seo_redirects', ['old_url' => '/products/طرح-12', 'new_url' => '/products/طرح-جدید', 'code' => 308]);
        $this->assertDatabaseHas('seo_redirects', ['old_url' => '/en/products/t-shirt', 'new_url' => '/en/products/new-shirt', 'code' => 308]);
    }

    public function test_list_queries_are_constant_and_permissions_are_enforced():void
    {
        $this->admin();$category=$this->category();$this->postJson('/api/v1/admin/catalog/products',$this->payload($category->id,'p-1','p-1'))->assertCreated();
        DB::enableQueryLog();DB::flushQueryLog();$this->getJson('/api/v1/admin/catalog/products')->assertOk();$one=count(DB::getQueryLog());DB::disableQueryLog();
        for($i=2;$i<=15;$i++)$this->postJson('/api/v1/admin/catalog/products',$this->payload($category->id,'p-'.$i,'p-'.$i))->assertCreated();
        DB::enableQueryLog();DB::flushQueryLog();$this->getJson('/api/v1/admin/catalog/products')->assertOk();$many=count(DB::getQueryLog());DB::disableQueryLog();$this->assertSame($one,$many);
        $user=$this->admin([]);$this->getJson('/api/v1/admin/catalog/products')->assertForbidden();$this->postJson('/api/v1/admin/catalog/products',[])->assertForbidden();$this->putJson('/api/v1/admin/catalog/products/1',[])->assertForbidden();
    }

    public function test_guest_is_unauthorized():void
    {
        $this->getJson('/api/v1/admin/catalog/products')->assertUnauthorized();
    }
}
