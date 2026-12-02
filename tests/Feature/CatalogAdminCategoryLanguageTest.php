<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Modules\Auth\Databases\Seeders\RolesAndPermissionsSeeder;
use Modules\Users\Models\User;
use Tests\TestCase;

class CatalogAdminCategoryLanguageTest extends TestCase
{
    use RefreshDatabase;

    private function admin(array $permissions): User
    {
        $this->seed(RolesAndPermissionsSeeder::class);
        $user=User::create(['identifier'=>uniqid('catalog-',true),'email'=>uniqid().'@example.test','first_name'=>'Catalog','last_name'=>'Admin','password'=>bcrypt('test'),'type'=>'admin','user_type'=>'Admin','is_active'=>true]);
        $user->givePermissionTo($permissions);
        $this->actingAs($user,'api');
        return $user;
    }

    private function categoryPayload(string $faSlug='پوشاک', string $enSlug='clothing'): array
    {
        return ['is_active'=>true,'position'=>2,'translations'=>[
            'fa'=>['name'=>'پوشاک','slug'=>$faSlug,'description'=>'توضیح فارسی','print_description'=>'راهنمای چاپ فارسی'],
            'en'=>['name'=>'Clothing','slug'=>$enSlug,'description'=>'English description','print_description'=>'English print guide'],
        ]];
    }

    public function test_bilingual_category_crud_status_order_and_validation(): void
    {
        $this->admin(['catalog.categories.view','catalog.categories.create','catalog.categories.update']);
        $id=$this->postJson('/api/v1/admin/catalog/categories',$this->categoryPayload())
            ->assertCreated()->assertJsonPath('is_active',true)->assertJsonPath('position',2)
            ->assertJsonPath('translations.fa.print_description','راهنمای چاپ فارسی')->json('id');
        $this->getJson('/api/v1/admin/catalog/categories?search=Clothing')->assertOk()->assertJsonPath('categories.total',1)->assertJsonPath('categories.data.0.translations.en.name','Clothing');
        $updated=$this->categoryPayload('لباس','apparel'); $updated['version']=1; $updated['is_active']=false; $updated['position']=9; $updated['translations']['en']['name']='Apparel';
        $this->putJson('/api/v1/admin/catalog/categories/'.$id,$updated)->assertOk()->assertJsonPath('is_active',false)->assertJsonPath('position',9)->assertJsonPath('translations.en.slug','apparel');
        $this->assertDatabaseHas('catalog_categories',['id'=>$id,'name'=>'پوشاک','slug'=>'لباس','is_active'=>false,'position'=>9]);
        $this->assertDatabaseHas('content_translations',['category_id'=>$id,'locale'=>'en','name'=>'Apparel','print_description'=>'English print guide']);

        $this->postJson('/api/v1/admin/catalog/categories',$this->categoryPayload('دوم','apparel'))->assertStatus(422)->assertJsonValidationErrors('translations.en.slug');
        $bad=$this->categoryPayload('اسکریپت','script'); $bad['translations']['fa']['description']='<script>alert(1)</script>';
        $this->postJson('/api/v1/admin/catalog/categories',$bad)->assertStatus(422)->assertJsonValidationErrors('translations.fa.description');
        $missing=$this->categoryPayload(); $missing['translations']['en']['status'] = 'published'; unset($missing['translations']['en']['name']);
        $this->actingAs($this->admin(['catalog.categories.create', 'catalog.categories.publish']), 'api');
        $this->postJson('/api/v1/admin/catalog/categories',$missing)->assertStatus(422)->assertJsonValidationErrors('translations.en.name');
    }

    public function test_language_management_default_guards_code_cascade_and_validation(): void
    {
        $this->admin(['catalog.languages.view','catalog.languages.create','catalog.languages.update','catalog.languages.delete']);
        $this->getJson('/api/v1/admin/catalog/languages')->assertOk()->assertJsonCount(2)->assertJsonPath('0.code','fa')->assertJsonPath('0.is_default',true);
        $this->postJson('/api/v1/admin/catalog/languages',['code'=>'de','name'=>'Deutsch','direction'=>'ltr','is_active'=>true,'position'=>3])->assertCreated();
        DB::table('content_translations')->insert(['entity_type'=>'category','category_id'=>DB::table('catalog_categories')->insertGetId(['name'=>'X','slug'=>'x']),'locale'=>'de','name'=>'Deutsch','slug'=>'deutsch']);
        $this->putJson('/api/v1/admin/catalog/languages/de',['code'=>'fr','name'=>'Français','direction'=>'ltr','is_active'=>true,'position'=>4])->assertOk()->assertJsonPath('code','fr');
        $this->assertDatabaseHas('content_translations',['locale'=>'fr','name'=>'Deutsch']);
        $this->postJson('/api/v1/admin/catalog/languages/fr/default')->assertOk()->assertJsonPath('is_default',true);
        $this->putJson('/api/v1/admin/catalog/languages/fr',['code'=>'fr','name'=>'Français','direction'=>'ltr','is_active'=>false,'is_default'=>true,'position'=>4])->assertStatus(422);
        $this->deleteJson('/api/v1/admin/catalog/languages/fr')->assertStatus(422);
        $this->putJson('/api/v1/admin/catalog/languages/en',['code'=>'en','name'=>'<script>x</script>','direction'=>'sideways','is_active'=>true,'position'=>1])->assertStatus(422);
        $this->postJson('/api/v1/admin/catalog/languages',['code'=>'EN!','name'=>'Bad','direction'=>'ltr','is_active'=>true,'position'=>3])->assertStatus(422);
        $this->getJson('/api/v1/languages')->assertOk()->assertJsonFragment(['code'=>'fr','is_default'=>true]);
    }

    public function test_every_admin_operation_is_denied_without_its_permission(): void
    {
        $this->getJson('/api/v1/admin/catalog/categories')->assertUnauthorized();
        $user=$this->admin([]);
        foreach ([
            ['get','/api/v1/admin/catalog/categories',[]],['post','/api/v1/admin/catalog/categories',$this->categoryPayload()],
            ['put','/api/v1/admin/catalog/categories/1',$this->categoryPayload()],['get','/api/v1/admin/catalog/languages',[]],
            ['post','/api/v1/admin/catalog/languages',[]],['put','/api/v1/admin/catalog/languages/en',[]],
            ['post','/api/v1/admin/catalog/languages/en/default',[]],['delete','/api/v1/admin/catalog/languages/en',[]],
        ] as [$method,$url,$payload]) {
            $this->json(strtoupper($method),$url,$payload)->assertForbidden();
        }
    }
}
