<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\{DB,Storage};
use Modules\Catalog\Models\{Category,Product,ProductModel};
use Modules\Users\Models\User;
use Tests\TestCase;

class CatalogAdminImageTest extends TestCase
{
    use RefreshDatabase;
    use \Tests\PublishesCatalogFixtures;
    private function admin(array$permissions=['catalog.images.view','catalog.images.manage']):User{$this->seed(\Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder::class);$u=User::create(['identifier'=>uniqid('image-'),'email'=>uniqid().'@example.test','first_name'=>'Image','last_name'=>'Admin','password'=>bcrypt('x'),'type'=>'admin','user_type'=>'Admin','is_active'=>true]);$u->givePermissionTo($permissions);$this->actingAs($u,'api');return$u;}
    private function product():Product{$c=Category::create(['name'=>'C','slug'=>uniqid('c')]);$m=ProductModel::create(['category_id'=>$c->id,'name'=>'M','slug'=>uniqid('m')]);return Product::create(['name'=>'P','title'=>'P','slug'=>uniqid('p'),'product_model_id'=>$m->id,'status'=>'draft']);}
    private function data(string$name='photo.jpg',bool$primary=true):array{return['image'=>UploadedFile::fake()->image($name,1200,800),'is_primary'=>$primary?'1':'0','position'=>'2','alt'=>['fa'=>'نمای محصول','en'=>'Product view']];}

    public function test_upload_bilingual_alt_order_replace_delete_and_no_private_metadata():void
    {
        Storage::fake('public');$this->admin();$p=$this->product();$base="/api/v1/admin/catalog/products/$p->id/images";
        $first=$this->postJson($base,$this->data())->assertCreated()->assertJsonPath('is_primary',true)->assertJsonPath('translations.en.alt','Product view')->assertJsonMissingPath('stored_path')->assertJsonMissingPath('original_name');$id=$first->json('id');
        $firstPath="catalog/products/$p->id/".basename(parse_url($first->json('url'),PHP_URL_PATH));$this->assertNotNull(Product::find($p->id)->main_image_url);Storage::disk('public')->assertExists($firstPath);
        $second=$this->postJson($base,$this->data('side.png',false))->assertCreated();$secondId=$second->json('id');
        $this->putJson($base.'/order',['items'=>[['id'=>$id,'position'=>1],['id'=>$secondId,'position'=>0]],'primary_id'=>$secondId])->assertOk()->assertJsonPath('0.id',$secondId)->assertJsonPath('0.is_primary',true);
        $this->publishProductFixture($p->id);
        $p->update(['status'=>'published','is_visible'=>true,'published_at'=>'2020-01-01']);$this->getJson('/api/v1/products/'.$p->slug)->assertOk()->assertJsonCount(2,'images');
        $replacement = $this->postJson("/api/v1/admin/catalog/images/$id/replace",$this->data('replacement.webp',false))
            ->assertOk()->assertJsonPath('mime_type','image/webp')->json('url');
        Storage::disk('public')->assertMissing($firstPath);
        $this->deleteJson("/api/v1/admin/catalog/images/$secondId")->assertNoContent();$this->assertNull(Product::find($p->id)->main_image_url);
        $this->getJson($base)->assertOk()->assertJsonCount(1,'images')->assertJsonPath('images.0.translations.fa.alt','نمای محصول');
        $this->getJson('/api/v1/products')->assertOk()->assertJsonPath('data.0.main_image_url', $replacement);
        $this->getJson('/api/v1/products/'.$p->slug)->assertOk()
            ->assertJsonPath('main_image_url', $replacement)->assertJsonCount(1, 'images');
    }

    public function test_validation_rejects_content_extension_dimension_script_and_cross_product_order():void
    {
        Storage::fake('public');$this->admin();$p=$this->product();$base="/api/v1/admin/catalog/products/$p->id/images";
        $fake=UploadedFile::fake()->createWithContent('shell.jpg','<?php echo 1;');$this->postJson($base,array_merge($this->data(),['image'=>$fake]))->assertStatus(422)->assertJsonValidationErrors('image');
        $large=UploadedFile::fake()->create('large.jpg',5121,'image/jpeg');$this->postJson($base,array_merge($this->data(),['image'=>$large]))->assertStatus(422)->assertJsonValidationErrors('image');
        $jpg=UploadedFile::fake()->image('actual.jpg',20,20);$wrong=new UploadedFile($jpg->getRealPath(),'wrong.png','image/png',null,true);$this->postJson($base,array_merge($this->data(),['image'=>$wrong]))->assertStatus(422)->assertJsonValidationErrors('image');
        config(['catalog.images.max_width'=>10]);$this->postJson($base,$this->data())->assertStatus(422)->assertJsonValidationErrors('image');config(['catalog.images.max_width'=>6000]);
        $unsafe=$this->data();$unsafe['alt']['en']='<script>x</script>';$this->postJson($base,$unsafe)->assertStatus(422)->assertJsonValidationErrors('alt.en');
        $one=$this->postJson($base,$this->data())->assertCreated()->json('id');$other=$this->product();$otherId=$this->postJson("/api/v1/admin/catalog/products/$other->id/images",$this->data())->assertCreated()->json('id');
        $this->putJson($base.'/order',['items'=>[['id'=>$one,'position'=>0],['id'=>$otherId,'position'=>1]],'primary_id'=>$one])->assertStatus(422);
    }

    public function test_permissions_are_enforced():void
    {
        $this->getJson('/api/v1/admin/catalog/products/1/images')->assertUnauthorized();$u=$this->admin([]);$p=$this->product();$this->getJson("/api/v1/admin/catalog/products/$p->id/images")->assertForbidden();$this->postJson("/api/v1/admin/catalog/products/$p->id/images",[])->assertForbidden();$this->deleteJson('/api/v1/admin/catalog/images/1')->assertForbidden();
    }

    public function test_image_accepts_no_alt_and_public_response_omits_the_field(): void
    {
        Storage::fake('public');
        $this->admin();
        $product = $this->product();
        $this->publishProductFixture($product->id);
        $product->update(['status' => 'published', 'published_at' => '2020-01-01']);
        $data = $this->data();
        unset($data['alt']);
        $this->postJson("/api/v1/admin/catalog/products/$product->id/images", $data)->assertCreated();
        $this->getJson("/api/v1/products/$product->slug")->assertOk()
            ->assertJsonCount(1, 'images')->assertJsonMissingPath('images.0.alt');
    }
}
